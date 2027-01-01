import { generateMnemonic, mnemonicToSeedWebcrypto, validateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/english.js";
import { keysFrom } from "./seal.ts";

// The key that managers print: twelve words, made and read the standard way (BIP-39). They hold 128 random
// bits, far too many to guess, and a mistyped word is noticed at once.
export const newPhrase = () => generateMnemonic(wordlist);

// The words as typed or pasted, without numbers, commas and capitals.
export const cleanPhrase = (typed: string) =>
  (typed.toLowerCase().match(/[a-z]+/g) ?? []).join(" ");

// Throws if these aren't the words of a key.
export async function keysFromPhrase(phrase: string) {
  if (!validateMnemonic(phrase, wordlist)) throw new Error("Not a key");
  return keysFrom(await mnemonicToSeedWebcrypto(phrase));
}
