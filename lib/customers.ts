import { customersKey } from "./customersKey.ts";
import { contextOf, type Keys, open, seal } from "./seal.ts";

// Who a customer is, before they have said it. An `email` comes with it, to the contact person. The EU's agreement
// wants all of it.
export const nobody = { name: "", address: "", person: "", position: "" };
export type Customer = typeof nobody & { email: string };

// GDPR wants an agreement that says who they are, and we have to reach them if something leaks. It is locked in the
// browser, so our server can't read it. It only knows the addresses of the managers.
export function lockCustomer(customer: Customer) {
  const trimmed = Object.entries(customer).map(([detail, text]) => [detail, text.trim()]);
  return seal(customersKey, Object.fromEntries(trimmed), contextOf.customer());
}

// `keys` are made from the words on our paper. Only server/scripts/customers.ts has a use for this.
export const openCustomer = (keys: Keys, sealed: string) =>
  open<Customer>(keys, sealed, contextOf.customer());
