import { useState } from "react";
import type { WithNewLogin } from "@/manager/Account";
import Card from "@/manager/shared/Card";
import EnterKey from "./EnterKey";
import NewKey from "./NewKey";

// Carry the old keys forward unless the manager explicitly starts over. `onCheck` gets the words that they type, and
// gives what to carry. It throws if those aren't the words of the key in use.
type Props<Kept> = {
  organization: string;
  onCheck: (typed: string) => Promise<Kept>; // only a yes in the demo, which has nothing to carry
  onSave: (phrase: string, keyring?: Kept) => unknown;
  onCancel: () => void;
  withNewLogin: WithNewLogin;
};
export default function ReplaceKey<Kept>({
  organization,
  onCheck,
  onSave,
  onCancel,
  withNewLogin,
}: Props<Kept>) {
  const [keyring, setKeyring] = useState<Kept | null>(null);

  const check = async (typed: string) => setKeyring(await onCheck(typed));

  if (!keyring)
    return (
      <EnterKey
        of="Settings.key.current"
        organization={organization}
        onEnter={check}
        onSave={onSave}
        onCancel={onCancel}
        withNewLogin={withNewLogin}
      />
    );
  return (
    <Card>
      <NewKey organization={organization} onSave={(phrase) => onSave(phrase, keyring)} />
    </Card>
  );
}
