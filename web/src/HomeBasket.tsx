import { useLanguage } from "./locales/LanguageProvider";
import { numberMessage } from "./locales/messages";
import type { Language } from "./locales/preferences";
import { useEffect, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { buildCartLines, type StoreScope } from "./comparison";
import { usableLists, type ListService } from "./cloudLists";
import { fromListProductId, indexProducts } from "./listIds";
import { planForList, planHeadline, type ListPlan, type PlanChoices } from "./listPlan";
import type { ListItem } from "./listSync";
import type { GroceryProduct } from "./data";
import type { CloudBasket } from "./useCloudBasket";
import { chainName } from "./chains";
import { formatEuro } from "./format";
import { TogetherLine } from "./ShareBasket";

export function basketMarket(plan: ListPlan, language: Language = "de") {
  const names = plan.storeIds.map(chainName).join(" + ");
  const headline = planHeadline(plan, language);
  if (plan.mode === "split" || language !== "de") return `${headline} · ${names}`;
  if (plan.strategy === "store" || plan.strategy === "cheapest" || plan.complete) return `${headline} bei ${names}`;
  return `${headline} ${names}`;
}

export function HomeBasket({ count, plan, loading, basket, service, products, scope, choices, threeMarkets, onBrowse, onOpen, onShop }: {
  count: number;
  plan: ListPlan | undefined;
  loading: boolean;
  basket: CloudBasket;
  service: ListService | null;
  products: GroceryProduct[];
  scope: StoreScope;
  choices: PlanChoices;
  threeMarkets: boolean;
  onBrowse: () => void;
  onOpen: () => void;
  onShop: () => void;
}) {
  const { t, language } = useLanguage();
  const account = basket.account;
  const lists = account ? usableLists(account.overview, account.personalId).filter((list) => list.id !== basket.activeList?.id).slice(0, 2) : [];
  const listKey = lists.map((list) => list.id).join(",");
  const [saved, setSaved] = useState<{ key: string; items: Record<string, ListItem[]> }>();
  useEffect(() => {
    if (!service || !listKey) return;
    let active = true;
    Promise.all(listKey.split(",").map(async (id) => {
      try {
        return [id, await service.loadItems(id)] as const;
      } catch {
        return [id, []] as const;
      }
    })).then((entries) => {
      if (active) setSaved({ key: listKey, items: Object.fromEntries(entries) });
    });
    return () => { active = false; };
  }, [listKey, service, account]);

  const index = useMemo(() => lists.length ? indexProducts(products) : undefined, [listKey, products]);
  const priced = Boolean(plan?.storeIds.length);
  // Geteilter Korb: „Gemeinsam mit Anna“ auf der Karte.
  const together = <TogetherLine names={basket.others.map((member) => member.displayName)} className="home-together" />;
  const title = loading && count ? t("basket.prices.loading") : priced && plan ? basketMarket(plan, language) : t("basket.prices.empty");

  return (
    <section className="home-section home-baskets" aria-labelledby="home-baskets-title">
      <h2 className="display-title" id="home-baskets-title">{t("basket.current")}</h2>
      {count ? (
        <div className="surface-card home-basket-current">
          {together}
          <button type="button" className="home-basket-summary" onClick={onOpen}>
            <span><small>{numberMessage(t, "basket.items.one", "basket.items.other", count)}</small><strong>{title}</strong></span>
            {plan && priced && !loading ? <span className="home-basket-sum"><strong>{formatEuro(plan.total)}</strong>{!plan.complete ? <small>{t("basket.prices.subtotal")}</small> : null}</span> : <ChevronRight size={18} aria-hidden="true" />}
          </button>
          {plan && !loading ? <button className="button button-primary" type="button" onClick={onShop}>{t("basket.shop")}</button> : null}
        </div>
      ) : (
        <div className="surface-card home-basket-empty-row">
          <strong>{t("basket.create.first")}</strong>
          <button className="button button-primary" type="button" onClick={onBrowse}>{t("search.input")}</button>
        </div>
      )}
      {lists.map((list) => {
        const items = (saved?.key === listKey ? saved.items[list.id] : undefined)?.filter((item) => !item.checked);
        const cart: Record<string, number> = {};
        for (const item of items ?? []) {
          const id = index && fromListProductId(item.productId, index);
          if (id) cart[id] = (cart[id] ?? 0) + item.quantity;
        }
        const preview = planForList(buildCartLines(cart, products, scope), scope, choices[list.id], { threeMarkets });
        const complete = preview?.complete && Object.keys(cart).length === items?.length;
        const summary = preview?.storeIds.length
          ? `${!complete && preview.complete ? preview.storeIds.map(chainName).join(" + ") : basketMarket(preview, language)} · ${complete ? "" : `${t("basket.prices.subtotal")} `}${formatEuro(preview.total)}`
          : undefined;
        return (
          <button key={list.id} type="button" className="surface-card home-basket-summary home-basket-saved" onClick={() => {
            void basket.selectList(list.id);
            onOpen();
          }}>
            <span><strong>{list.emoji} {list.name.trim() || t("nav.basket")}</strong>{summary ? <small>{summary}</small> : null}</span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        );
      })}
    </section>
  );
}
