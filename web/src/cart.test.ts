import { describe, expect, it } from "vitest";
import { addItem, cartItemCount, changeQuantity, clearCart, removeItem, restoreItems } from "./cart";

describe("basket operations", () => {
  it("adds, changes and removes items within the quantity limit", () => {
    expect(addItem({}, "milk")).toEqual({ milk: 1 });
    expect(addItem({ milk: 99 }, "milk")).toEqual({ milk: 99 });
    expect(changeQuantity({ milk: 2 }, "milk", -1)).toEqual({ milk: 1 });
    expect(changeQuantity({ milk: 1, bread: 1 }, "milk", -1)).toEqual({ bread: 1 });
    expect(removeItem({ milk: 1, bread: 2 }, "bread")).toEqual({ milk: 1 });
    expect(cartItemCount({ milk: 2, bread: 3 })).toBe(5);
  });

  it("empties the whole basket and keeps the removed items for undo", () => {
    const cart = { milk: 2, bread: 1 };
    const { next, removed } = clearCart(cart);
    expect(next).toEqual({});
    expect(removed).toEqual({ milk: 2, bread: 1 });
    expect(removed).not.toBe(cart);
  });

  it("restores cleared items without losing items added afterwards", () => {
    const { removed } = clearCart({ milk: 2, bread: 98 });
    expect(restoreItems({ bread: 3, eggs: 1 }, removed)).toEqual({ milk: 2, bread: 99, eggs: 1 });
  });
});
