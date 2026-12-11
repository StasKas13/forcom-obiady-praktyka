# Forcom Obiad

Aplikacja do zamawiania obiadów dla pracowników. Admin wkleja tygodniowe menu z maili od restauracji,
pracownicy wybierają obiady na przyszły tydzień, a admin dostaje podsumowanie dla dostawców
i raport „na piętro” do rozdzielenia dostawy.

Opis działania i decyzje projektowe: [docs/PROJEKT.md](docs/PROJEKT.md).

## Wymagania

- Node.js 22.13 lub nowszy (używany jest wbudowany moduł `node:sqlite`, więc nie trzeba instalować osobnej bazy danych).

## Uruchomienie

```powershell
npm install          # instalacja zależności (backend + frontend)
npm run seed:demo    # opcjonalnie: przykładowi pracownicy, dostawcy i menu
```

**Tryb deweloperski** (przeładowanie po każdej zmianie kodu):

```powershell
npm run dev
```

Frontend: http://localhost:5173 (zapytania `/api` są przekierowywane do backendu na porcie 3001).

**Tryb „produkcyjny”** (jeden proces, frontend serwowany przez backend):

```powershell
npm run build
npm start
```

Aplikacja: http://localhost:3001. Port zmienia zmienna `PORT`.

## Rozpoznawanie menu przez AI (opcjonalne)

W „Zmienne menu” obok zwykłego rozpoznawania jest przycisk **„Rozpoznaj z AI”**. Radzi sobie z nietypowym
formatem maila lepiej niż reguły. Domyślnie działa **lokalnie i za darmo** przez [Ollamę](https://ollama.com):

```powershell
winget install Ollama.Ollama     # raz; Ollama startuje sama (ikona w zasobniku)
ollama pull qwen2.5:3b           # raz; ok. 2 GB
```

Mail nie opuszcza komputera. Na laptopie bez karty graficznej rozpoznanie trwa ok. 30–60 s (pierwsze
po starcie dłużej, bo model się ładuje). Jeśli Ollama nie działa albo nie ma modelu, panel pokazuje, co zrobić,
a zwykłe rozpoznawanie działa jak wcześniej.

Opcjonalnie zamiast Ollamy można użyć Claude (Anthropic API, płatne za użycie). Skopiuj `server/.env.example`
jako `server/.env`, wpisz `ANTHROPIC_API_KEY=...` i zrestartuj serwer. Wszystkie ustawienia
(model, adres Ollamy, `MENU_LLM=off` do ukrycia przycisku) są opisane w `server/.env.example`.

Przez publiczny link (tunel Cloudflare) zapytanie trwające ponad ok. 100 s zostanie przerwane. Rozpoznawanie
lokalnym modelem najlepiej robić pod http://localhost:3001.

## Na telefonie

Aplikacja dopasowuje się do szerokości ekranu. Na telefonie (węższym niż 600 px):
- „Zamów obiad” i „Zamówienia innych” domyślnie działają w trybie **Karty**: przesuń w prawo = biorę,
  w lewo = dalej (przełącznik „Karty / Lista” nad treścią),
- w trybie listy „Zamów obiad” pokazuje jeden dzień naraz, z zakładkami Pn–Pt (✓ przy zamówionych dniach),
- tabele (Użytkownicy, Stałe menu, Dostawcy, Na piętro, Zamówienia innych) zamieniają się w karty,
- okna edycji otwierają się na cały ekran.

**Jak otworzyć na telefonie:**
- W tej samej sieci Wi-Fi co komputer: `http://<adres-IP-komputera>:3001`. Zapora Windows może blokować
  port 3001, wtedy trzeba ją odblokować dla Node.js.
- Z dowolnego miejsca: tymczasowy link HTTPS z tunelu (sekcja niżej).

**Ikona na ekranie głównym:** przez HTTPS (np. link z tunelu) można dodać aplikację do ekranu głównego:
Android/Chrome → menu ⋮ → *Dodaj do ekranu głównego*; iPhone/Safari → *Udostępnij* → *Do ekranu początkowego*.
Uruchamia się wtedy jak zwykła aplikacja: z ikoną, bez paska adresu przeglądarki.

Na komputerze widok telefonu można podejrzeć w przeglądarce: F12, a potem Ctrl+Shift+M.

## Tymczasowy link HTTPS (np. do pokazania)

Wymaga `cloudflared` (`winget install Cloudflare.cloudflared`). W dwóch terminalach:

```powershell
npm start        # terminal 1: aplikacja na porcie 3001
npm run tunel    # terminal 2: publiczny adres https://….trycloudflare.com (pojawi się w logu)
```

- Adres jest losowy i zmienia się przy każdym uruchomieniu tunelu.
- Działa tylko, dopóki ten komputer i oba procesy są włączone. Ctrl+C w terminalu 2 wyłącza dostęp z zewnątrz.
- Przed wystawieniem ustaw adminowi silne hasło: `npm run admin:haslo` (wypisze nowe losowe hasło).
- Aplikacja ma limit nieudanych logowań (10 na 15 minut na adres IP i na login). Przez HTTPS ciasteczko sesji jest wysyłane tylko szyfrowanym połączeniem.

## Logowanie e-mailem i pierwsze logowanie

Pracownicy logują się e-mailem firmowym. Konto mogą założyć sami, ale tylko adresy wpisane do pliku
`server/data/dozwolone-maile.txt` (tworzy się przy pierwszym starcie serwera):

```
# komentarz
jan.kowalski@forcom.com.pl
anna.nowak@forcom.com.pl
```

- Jeden adres w linii, wielkość liter nie ma znaczenia, linie z `#` są pomijane. Zmiany działają od razu, bez restartu.
- Na ekranie logowania jest jeden formularz. Gdy ktoś wpisze e-mail z listy, a nie ma jeszcze konta, po kliknięciu
  „Zaloguj” otwiera się okno „Pierwsze logowanie”: imię, nazwisko, piętro (wymagane) i nowe hasło. Konto dostaje typ „zwykły”.
  Uprawnienia admina nadaje się w panelu „Użytkownicy”.
- Usunięcie adresu z pliku nie blokuje istniejącego konta. Do tego służy dezaktywacja w „Użytkownikach”.
- Panel „Użytkownicy” pokazuje, ile adresów jest na liście i kto jeszcze nie założył konta.
- **Import z pliku .txt** w panelu „Użytkownicy”: jeden adres w linii albo lista z Outlooka
  (`Jan Kowalski <jan@forcom.com.pl>; anna@…`). Do wyboru jest „Dopisz” albo „Zastąp całą listę”, przed zapisem
  pokazuje się podgląd (nowe, już na liście, pominięte linie), a poprzednia wersja pliku trafia do `dozwolone-maile.txt.bak`.
- Plik leży w `server/data/`, więc (tak jak baza) nie trafia do repozytorium.

## Konta

| Login | Hasło | Uwagi |
|---|---|---|
| `admin` | `admin` | tworzone automatycznie przy pierwszym starcie; **zmień hasło** |
| loginy z zakładki „Użytkownicy” | `test1234` | tylko po `npm run seed:demo` (losowe, fikcyjne osoby) |

`npm run demo:losuj` losuje nowe imiona, nazwiska i loginy zwykłym użytkownikom. Piętra, hasła i zamówienia zostają bez zmian. Skrypt jest przeznaczony tylko do danych demo.

## Testy

```powershell
npm test
```

Testy obejmują parser maila z menu oraz pełny scenariusz API: menu, zamówienia, reguły dań, termin i raporty.

## Struktura

```
server/                  backend: Express + SQLite (node:sqlite)
  src/db.js              schemat bazy, tworzenie konta admina
  src/parser.js          rozpoznawanie menu z treści maila (lokalne, regułami)
  src/llm-parser.js      rozpoznawanie menu przez AI: lokalna Ollama albo Claude
  src/menu.js            dostępne dania na dzień, termin tygodnia
  src/routes/            API: auth, orders (pracownik), admin/*
  data/obiady.db         plik bazy (tworzony automatycznie, poza repozytorium)
client/                  frontend: React + MUI (Material Design) + Vite
  src/pages/             ekrany pracownika
  src/pages/admin/       ekrany panelu admina
```

Żeby zacząć od pustej bazy, zatrzymaj serwer i usuń katalog `server/data/`.
