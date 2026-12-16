export { fixtureById };

import fixtures from "@/fixtures.json";

const chatFixtures = [fixtures.default, ...fixtures.fixtures];

function fixtureById(id: string) {
  const fixture = chatFixtures.find((item) => item.id === id);
  if (!fixture) throw new Error(`Missing chat fixture: ${id}`);
  return fixture;
}
