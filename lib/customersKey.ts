// Locks who our customers are, and our copy of the server's secret. `npm run customers new` makes it, and writes it
// here. It can only lock: what opens is twelve words that we have on paper, and nowhere else. Without it nobody can
// sign up, and `npm run deploy` stops.
export const customersKey =
  "BGa3YFKh1O9K9nJHnXORX9WIWOX_3fwPNvqZdCGhoVdPNwwi_JHfmcN03gBoZ0OkzX_aXUmaiZVrRJAibjzvGMs";
