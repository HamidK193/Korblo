import unittest

from price_alerts_job import euro, push_messages, run, send_expo

HIT = {"alert_id": "a1", "user_id": "u1", "item_name": "Butter 250 g", "price": 1.59, "retailer": "Lidl"}


class FakeQuery:
    def __init__(self, client, table):
        self.client, self.table, self.calls = client, table, []

    def __getattr__(self, name):
        def call(*args, **kwargs):
            self.calls.append((name, args))
            return self
        return call

    def execute(self):
        self.client.log.append((self.table, self.calls))
        data = self.client.rows.get(self.table, [])
        return type("Result", (), {"data": data})()


class FakeClient:
    def __init__(self, hits=None, tokens=None):
        self.rows = {"push_tokens": tokens or []}
        self.hits, self.log = hits or [], []

    def table(self, name):
        return FakeQuery(self, name)

    def rpc(self, name, params):
        self.log.append(("rpc", name, params))
        hits = self.hits
        return type("Call", (), {"execute": lambda _self: type("Result", (), {"data": hits})()})()


class FakeResponse:
    def __init__(self, tickets):
        self.tickets = tickets

    def raise_for_status(self):
        return None

    def json(self):
        return {"data": self.tickets}


class PriceAlertJobTests(unittest.TestCase):
    def test_euro(self):
        self.assertEqual(euro(1.5), "1,50 €")
        self.assertEqual(euro("12.349"), "12,35 €")

    def test_messages_go_to_expo_devices_only(self):
        tokens = {"u1": [{"token": "ExponentPushToken[a]", "platform": "expo"},
                         {"token": "apns-device-token", "platform": "apns"}]}
        messages, skipped = push_messages([HIT], tokens)
        self.assertEqual(skipped, 1)
        [message] = messages
        self.assertEqual(message["to"], "ExponentPushToken[a]")
        self.assertEqual(message["title"], "Preisalarm: Butter 250 g")
        self.assertTrue(message["body"].startswith("Jetzt ab 1,59 € bei Lidl."))
        self.assertEqual(message["data"], {"screen": "alarme", "alert_id": "a1"})

    def test_push_off_only_refreshes(self):
        client = FakeClient(hits=[HIT])
        report = run(client, push=False, post=lambda *a, **k: self.fail("no push when off"))
        self.assertEqual(report, {"status": "succeeded", "new_matches": 1, "push": "aus"})
        self.assertEqual(client.log, [("rpc", "refresh_price_alerts", {})])

    def test_send_batches_and_removes_unregistered_devices(self):
        client = FakeClient()
        messages = [{"to": f"ExponentPushToken[{i}]"} for i in range(150)]
        calls = []

        def post(url, json, **kwargs):
            calls.append(len(json))
            tickets = [{"status": "ok"}] * len(json)
            if len(calls) == 2:
                tickets = [{"status": "error", "details": {"error": "DeviceNotRegistered"}}] + tickets[1:]
            return FakeResponse(tickets)

        report = send_expo(client, messages, post)
        self.assertEqual(calls, [100, 50])
        self.assertEqual(report, {"push_sent": 149, "push_failed": 1, "push_tokens_removed": 1})
        [(table, query)] = client.log
        self.assertEqual(table, "push_tokens")
        self.assertIn(("eq", ("token", "ExponentPushToken[100]")), query)

    def test_push_on_sends_to_devices_of_matched_users(self):
        client = FakeClient(hits=[HIT], tokens=[{"token": "ExponentPushToken[a]", "user_id": "u1", "platform": "expo"}])
        report = run(client, push=True, post=lambda url, json, **k: FakeResponse([{"status": "ok"}] * len(json)))
        self.assertEqual(report["push_sent"], 1)
        self.assertEqual(report["push_skipped"], 0)


if __name__ == "__main__":
    unittest.main()
