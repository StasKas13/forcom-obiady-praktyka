// Losowe, fikcyjne osoby do danych demo.

const FEMALE = ['Anna', 'Katarzyna', 'Magdalena', 'Agnieszka', 'Joanna', 'Ewa', 'Monika', 'Natalia', 'Karolina',
  'Aleksandra', 'Marta', 'Zofia', 'Julia', 'Maja', 'Weronika', 'Paulina', 'Dominika', 'Justyna', 'Beata', 'Iwona',
  'Alicja', 'Patrycja', 'Sylwia', 'Klaudia', 'Gabriela', 'Hanna', 'Izabela', 'Emilia', 'Oliwia', 'Renata'];
const MALE = ['Piotr', 'Tomasz', 'Michał', 'Paweł', 'Krzysztof', 'Marcin', 'Łukasz', 'Jakub', 'Bartosz', 'Grzegorz',
  'Adam', 'Mateusz', 'Kamil', 'Dawid', 'Rafał', 'Wojciech', 'Szymon', 'Maciej', 'Robert', 'Damian', 'Sebastian',
  'Przemysław', 'Artur', 'Filip', 'Igor', 'Hubert', 'Dariusz', 'Jarosław', 'Mariusz', 'Oskar'];
// Nazwiska na -ski/-cki/-dzki dostają żeńską końcówkę -ska/-cka/-dzka.
const SURNAMES = ['Kowalski', 'Wiśniewski', 'Lewandowski', 'Zieliński', 'Szymański', 'Woźniak', 'Kozłowski',
  'Jankowski', 'Mazur', 'Kwiatkowski', 'Krawczyk', 'Piotrowski', 'Grabowski', 'Nowakowski', 'Pawłowski', 'Michalski',
  'Adamczyk', 'Dudek', 'Zając', 'Wieczorek', 'Jabłoński', 'Król', 'Majewski', 'Olszewski', 'Jaworski', 'Wróbel',
  'Malinowski', 'Pawlak', 'Witkowski', 'Walczak', 'Stępień', 'Górski', 'Rutkowski', 'Michalak', 'Sikora', 'Ostrowski',
  'Baran', 'Duda', 'Szewczyk', 'Tomaszewski', 'Pietrzak', 'Marciniak', 'Wróblewski', 'Zalewski', 'Jakubowski',
  'Jasiński', 'Zawadzki', 'Sadowski', 'Bąk', 'Chmielewski', 'Włodarczyk', 'Borkowski', 'Czarnecki', 'Sawicki',
  'Sokołowski', 'Urbański', 'Kubiak', 'Maciejewski', 'Szczepański', 'Kucharski', 'Wilk', 'Kalinowski', 'Lis',
  'Mazurek', 'Wysocki', 'Adamski', 'Kaźmierczak', 'Wasilewski', 'Sobczak', 'Czerwiński', 'Andrzejewski', 'Cieślak'];

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const feminine = (s) => s.replace(/(ski|cki|dzki)$/, (m) => `${m.slice(0, -1)}a`);

export function toLogin(firstName, lastName) {
  return `${firstName[0]}${lastName}`.toLowerCase().replace(/ł/g, 'l')
    .normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Zwraca `count` różnych osób { firstName, lastName, login } z unikalnymi loginami. */
export function randomPeople(count, takenLogins = new Set()) {
  const people = [];
  const names = new Set();
  const logins = new Set(takenLogins);
  while (people.length < count) {
    const female = Math.random() < 0.5;
    const firstName = pick(female ? FEMALE : MALE);
    const lastName = female ? feminine(pick(SURNAMES)) : pick(SURNAMES);
    if (names.has(`${firstName} ${lastName}`)) continue;
    names.add(`${firstName} ${lastName}`);
    const base = toLogin(firstName, lastName);
    let login = base;
    for (let i = 2; logins.has(login); i++) login = `${base}${i}`;
    logins.add(login);
    people.push({ firstName, lastName, login });
  }
  return people;
}
