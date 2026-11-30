import { resolveCheckoutGroup, setCheckoutShop } from "./checkoutShop";

const A = { tenant_id: 1, tenant_name: "Mama Sarah", items: [] };
const B = { tenant_id: 2, tenant_name: "Kin Style", items: [] };

beforeEach(() => sessionStorage.clear());

test("boutique demandée encore dans le panier", () => {
  expect(resolveCheckoutGroup([A, B], 2)).toBe(B);
});

test("boutique retenue après connexion (sessionStorage)", () => {
  setCheckoutShop(1);
  expect(resolveCheckoutGroup([A, B], undefined)).toBe(A);
});

test("une seule boutique : choisie d'office", () => {
  expect(resolveCheckoutGroup([B], 1)).toBe(B);
});

test("plusieurs boutiques sans choix valable → aucune", () => {
  expect(resolveCheckoutGroup([A, B], 9)).toBeNull();
  expect(resolveCheckoutGroup(undefined, 1)).toBeNull();
});
