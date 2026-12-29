/** Finds people written as "@Full Name" in a text. Longer names win, so "@Ann Lee" is not read as "@Ann". */
export function findMentions(text: string, people: { id: string; name: string }[]): string[] {
  let rest = text;
  const found: string[] = [];
  for (const person of [...people].sort((a, b) => b.name.length - a.name.length)) {
    if (!rest.includes(`@${person.name}`)) continue;
    found.push(person.id);
    rest = rest.replaceAll(`@${person.name}`, '');
  }
  return found;
}
