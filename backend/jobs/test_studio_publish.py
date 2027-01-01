import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import requests
import studio_publish as studio


class StudioPublishTests(unittest.TestCase):
    def test_only_changed_approvals(self):
        article = "12345678-0000-0000-0000-000000000001"
        name = "eigen_" + article.replace("-", "")
        entries = {"same": {}, name: {"run": "studio-test", "article_id": article}}
        with (patch.object(studio.subprocess, "check_output", return_value=b'{"approved":{"same":{}}}'),
              patch.object(studio, "own_images", return_value=entries),
              patch.object(studio, "download_run", return_value=Path(".")),
              patch.object(studio, "upload") as upload, patch.object(studio, "requests") as http):
            studio.publish_changes("https://test", "key", Path("."))
        upload.assert_called_once()
        self.assertEqual(len(http.post.call_args_list), 2)
        link = http.post.call_args.kwargs["json"][0]
        self.assertEqual((link["neutral_key"], link["reason"]), (name, "eigenes_bild"))
        http.delete.assert_not_called()

    @patch.object(studio.time, "sleep")
    @patch.object(studio.requests, "post")
    def test_retry_only_index(self, post, sleep):
        post.side_effect = [Mock(status_code=500), Mock(status_code=200)]
        studio.refresh("https://test", "key")
        sleep.assert_called_once_with(5)
        self.assertEqual(post.call_count, 2)
        self.assertTrue(all(c.args[0].endswith("/catalog_search_refresh_images") for c in post.call_args_list))

    @patch.object(studio.requests, "post")
    def test_auth_failure_is_not_retried(self, post):
        post.return_value.status_code = 403
        post.return_value.raise_for_status.side_effect = requests.HTTPError()
        with self.assertRaises(requests.HTTPError):
            studio.refresh("https://test", "key")
        post.assert_called_once()
