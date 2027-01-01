// Who we are, in the order of the start page. What it says about each of us is under "People" in messages/, and the
// portraits are in public/people/. The title goes after the name there, and nowhere else.
export type Person = {
  id: "vanja" | "henric";
  name: string;
  title?: string;
  phone: string;
  linkedIn: string;
};
export const people: Person[] = [
  {
    id: "vanja",
    name: "Vanja Romlin",
    title: "PhD",
    phone: "+46 73 433 33 36",
    linkedIn: "https://www.linkedin.com/in/vanjaromlin",
  },
  {
    id: "henric",
    name: "Henric Romlin",
    phone: "+46 70 848 16 67",
    linkedIn: "https://www.linkedin.com/in/henricromlin",
  },
];
