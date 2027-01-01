// What people may write in a field. The browser itself says so when a field is empty, and we say the rest. Our server
// can't check who a customer is, as that is locked before it gets there, so these checks are all there are for that.

// What the server takes too: see server/check.ts. Browsers would let "anna@example" through.
export const EMAIL =
  /^(?!\.)(?!.*\.\.)[a-z0-9_'+\-.]*[a-z0-9_+-]@([a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/i;

const rules = {
  email: (text: string) => (EMAIL.test(text) && text.length <= 254 ? undefined : "email"),
  code: (text: string) => (text.replace(/\D/g, "").length === 8 ? undefined : "code"),
};
export type Rule = keyof typeof rules;

// What is wrong with it: the name of a text under "Fields" in messages/. Nothing if it is fine.
export function problemWith(
  value: string,
  { rule, required }: { rule?: Rule; required?: boolean },
) {
  const text = value.trim();
  if (!text) return value && required ? "empty" : undefined;
  return rules[rule!]?.(text);
}
