# Forcom Obiad: projekt

Nowa wersja wewnętrznej aplikacji do zamawiania obiadów, która zastępuje system w Silverlight.

## Role

| Rola | Uprawnienia |
|---|---|
| Pracownik (`user`) | zamawia obiady, przegląda swoje zamówienia, widzi zamówienia osób ze swojego piętra, zmienia hasło |
| Admin (`admin`) | wszystko co pracownik oraz użytkownicy, dostawcy, menu, termin zamówień, raporty i zamawianie w imieniu innych osób |

Każdy użytkownik ma przypisane **piętro** i **pokój**. Piętro widać w nagłówku aplikacji, a raporty admina
(lista osób bez zamówienia i raport „Na piętro”) grupują i filtrują dane po piętrach.

## Cykl tygodnia

1. **Admin wkleja menu.** Restauracje przysyłają maile z menu na przyszły tydzień. W „Zmienne menu” admin
   wybiera dostawcę, wkleja treść maila i klika „Rozpoznaj z AI” albo „Rozpoznaj dania (bez AI)”.
   Dania są rozpisywane na dni, wynik ląduje w edytowalnej siatce (pn–pt, dania główne + zupa),
   admin go poprawia i zapisuje.
2. **Pracownicy zamawiają** w „Zamów obiad” do terminu zamknięcia.
3. **Admin pilnuje terminu** w „Stan zamówień”. Widzi tam licznik i listę osób, które nie zamówiły
   (z piętrem i filtrem pięter), i może skopiować ich e-maile do przypomnienia.
4. **Po terminie** admin otwiera „Podsumowanie”, gdzie są liczby porcji u każdego dostawcy na każdy dzień.
   Przycisk „Kopiuj” daje gotowy tekst zamówienia do maila do restauracji.
5. **W dniu dostawy** raport „Na piętro” pokazuje, ile i jakich dań trafia na każde piętro, kto je dostaje
   i do którego pokoju. Raport można wydrukować.

## Reguły zamawiania

- Na dany dzień pracownik może zamówić **jedno danie główne**, **samą zupę** albo **danie główne + zupę**.
  Dwóch dań głównych nie da się zamówić.
- Zupę można wybrać tylko wtedy, gdy na ten dzień jest wprowadzona.
- Do wyboru są dania ze **wszystkich aktywnych dostawców**: zmienne menu danego dnia oraz pasujące dania stałe.
- Po terminie pracownik nie może zmienić zamówienia. Admin może, także w imieniu innej osoby.

## Rozpoznawanie menu

| Sposób | Jak działa | Koszt |
|---|---|---|
| Bez AI (`parser.js`) | reguły: nagłówki dni („Poniedziałek”, „07.12”), słowa kluczowe zup, usuwanie cen i numeracji | darmowe, lokalne, natychmiastowe |
| Z AI – lokalnie (domyślnie) | Ollama z modelem `qwen2.5:3b` zwraca JSON wymuszony schematem; serwer sprawdza format, odrzuca daty spoza tygodnia, duplikaty i puste pozycje | darmowe, bez internetu; ok. 30–60 s na mail na laptopie bez GPU |
| Z AI – Claude (opcjonalnie) | to samo przez Anthropic API (`claude-opus-5-5`, structured outputs) | płatne za użycie, wymaga `ANTHROPIC_API_KEY`; włącza się samo, gdy klucz jest ustawiony |

Klucza API Anthropic nie udało się uzyskać, dlatego domyślny jest lokalny model. Mały model (3B) myli się częściej
niż Claude, dlatego serwer sprawdza jego wynik z treścią maila (`checkAgainstSource`):
- zupy wpisane jako dania główne przenosi do zup (te same reguły co rozpoznawanie bez AI),
- odrzuca pozycje, których w mailu nie ma, i pisze o tym w uwagach,
- oznacza danie wpisane w większej liczbie dni, niż występuje w mailu.

Test na przykładowym mailu (laptop i5, bez GPU): ok. 40–70 s na mail, dni i zupy przypisane poprawnie,
ale model czasem obcina dodatki w nazwie dania. Rozpoznawanie bez AI poradziło sobie z tym samym mailem bezbłędnie,
więc AI przydaje się głównie przy nietypowo sformatowanych mailach.

We wszystkich przypadkach wynik trafia tylko do siatki do poprawy. Nic nie jest zapisywane, dopóki admin
nie kliknie „Zapisz menu”. Treść maila jest traktowana jako dane, nie polecenia. Przy Claude treść maila jest
wysyłana do Anthropic i zapytanie ma włączone automatyczne przełączenie na inny model, gdyby główny model
odmówił przetworzenia tekstu (`fallbacks: "default"`).

## Logowanie

- Logowanie e-mailem firmowym albo loginem (login zostaje dla kont bez e-maila, np. `admin`).
- **Pierwsze logowanie:** konto może założyć tylko osoba, której adres jest w pliku `server/data/dozwolone-maile.txt`
  (jeden adres w linii). Podaje imię, nazwisko, piętro, pokój i ustawia hasło. Nowe konto ma zawsze typ „zwykły”.
- Jeden adres e-mail = jedno konto (unikalny indeks w bazie).
- Nieudane logowania i próby rejestracji wliczają się do limitu prób (10 na 15 minut na adres IP i login).

**Znane ograniczenie:** aplikacja nie wysyła maili, więc nie potwierdza, że rejestrującą się osobą jest właściciel
adresu. Ktoś, kto zna adres kolegi z listy, mógłby założyć konto przed nim. Gdy prawdziwy właściciel zgłosi
problem, admin usuwa takie konto, a właściciel zakłada je ponownie. Rozważane było logowanie przez Google
(firma ma Google Workspace), ale na razie zostajemy przy samych mailach i hasłach. Do ewentualnego powrotu
potrzebny będzie OAuth Client ID z firmowego Google Cloud.

## Zamówienia innych

Każdy zalogowany pracownik ma stronę „Zamówienia innych”: wybiera dzień i widzi, kto **z jego piętra** co zamówił
(nazwisko i imię, danie główne, zupa) oraz ranking najczęściej zamawianych dań na tym piętrze. Zamówień z innych
pięter nie widać. Ograniczenie jest po stronie serwera (`GET /api/orders/day` zwraca tylko piętro zalogowanej
osoby), więc nie da się go obejść ręcznym zapytaniem. Całą firmę widzi admin w raporcie „Na piętro”.
Strona nie pokazuje e-maili ani numerów pokojów. Zamówienia są widoczne od razu po zapisaniu, także przed terminem.

## Termin zamówień

Admin ustawia dla każdego tygodnia **datę i godzinę zamknięcia** zamówień („Stan zamówień”). Może też
zamknąć zamówienia od razu albo wrócić do terminu domyślnego. Jeśli nic nie ustawi, obowiązuje termin
domyślny: **czwartek przed danym tygodniem, godz. 12:00**.

## Stałe menu

Dania dostępne niezależnie od maila. Każde ma dostawcę, rodzaj (danie główne / zupa), dzień tygodnia
(codziennie albo konkretny dzień) oraz tygodnie (zawsze / parzyste / nieparzyste wg numeracji ISO).

## Danie domyślne (opcja)

W „Podsumowaniu” admin może dopisać dodatkowe porcje wybranego dania na wybrany dzień, np. dla gości.
Doliczają się one do zamówienia u dostawcy, ale nie pojawiają się w raporcie „Na piętro”. Funkcja jest
opcjonalna i można z niej nie korzystać.

## Poza zakresem (ustalone)

- Ceny i płatności: aplikacja nie liczy kosztów.
- Migracja danych ze starego systemu: użytkownicy są zakładani od nowa.

## Usuwanie danych a historia

- Użytkownika z historią zamówień nie da się skasować, jest tylko **dezaktywowany** (nie może się zalogować
  i znika z list osób bez zamówienia).
- Danie stałe z zamówieniami jest **wyłączane** zamiast kasowane.
- Przy ponownym zapisie zmiennego menu dania, które mają już zamówienia, zachowują swoje id. Poprawka opisu
  (np. literówki) nie gubi zamówień. Skasowanie takiego dania jest blokowane z komunikatem.
- Dostawcy z daniami nie da się skasować, można go oznaczyć jako nieaktywnego.

## Technologia

Wszystko jest darmowe i działa lokalnie (wyjątek: opcjonalny tryb Claude przez Anthropic API):

| Warstwa | Wybór |
|---|---|
| Backend | Node.js + Express 5 |
| Baza | SQLite przez wbudowany moduł `node:sqlite` (jeden plik `server/data/obiady.db`) |
| Frontend | React 19 + MUI 7 (Material Design) + Vite |
| Logowanie | e-mail firmowy (lub login) + hasło (bcrypt), sesja w ciasteczku httpOnly; samodzielna rejestracja tylko z listy w pliku |
| Fonty | Roboto z pakietu `@fontsource` (bez Google Fonts) |
| AI (rozpoznawanie menu) | lokalnie: Ollama + `qwen2.5:3b`; opcjonalnie Claude przez `@anthropic-ai/sdk`; schemat odpowiedzi w `zod` |

## Model danych

```
users            id, login, first_name, last_name, email, floor, room, role, password_hash, active
sessions         token, user_id, expires_at
suppliers        id, name, email, phone, active
menu_items       id, supplier_id, description, category [main|soup], menu_type [weekly|fixed],
                 date (weekly), weekday (fixed: NULL = codziennie), week_parity [all|even|odd], position, active
weeks            week_start, deadline            -- termin ustawiony przez admina
orders           user_id, date, main_item_id, soup_item_id   -- PK (user_id, date)
default_portions date, menu_item_id, quantity
```

Reguła „najwyżej jedno danie główne i jedna zupa dziennie” wynika ze struktury tabeli `orders`
(jeden wiersz na osobę i dzień, osobne kolumny na danie i zupę). Serwer dodatkowo sprawdza, czy wybrane
pozycje są dostępne w danym dniu i mają właściwą kategorię.

## Możliwe rozszerzenia

- Automatyczne przypomnienia e-mail (SMTP firmowy) przed terminem.
- Logowanie przez Active Directory.
- Eksport podsumowania do PDF/Excel.
- Historia zamówień pracownika i statystyki.
