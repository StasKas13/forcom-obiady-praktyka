# Forcom Obiad: projekt

Nowa wersja wewnętrznej aplikacji do zamawiania obiadów, która zastępuje system w Silverlight.

## Role

| Rola | Uprawnienia |
|---|---|
| Pracownik (`user`) | zamawia obiady, przegląda swoje zamówienia, widzi zamówienia osób ze swojego piętra, zmienia hasło |
| Admin (`admin`) | wszystko co pracownik oraz użytkownicy, dostawcy, menu, termin zamówień, raporty i zamawianie w imieniu innych osób |

Każdy użytkownik ma przypisane **piętro** (obiady są dostarczane na piętra, nie do pokoi). Piętro widać w nagłówku aplikacji, a raporty admina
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
5. **W dniu dostawy** raport „Na piętro” pokazuje, ile i jakich dań trafia na każde piętro
   i kto je dostaje. Raport można wydrukować.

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
  (jeden adres w linii). Wpisuje e-mail na ekranie logowania i klika „Zaloguj”; jeśli konta jeszcze nie ma, otwiera się
  okno „Pierwsze logowanie”, w którym podaje imię, nazwisko, piętro i ustawia hasło. Nowe konto ma zawsze typ „zwykły”.
- Admin może zaimportować listę z pliku `.txt` w panelu „Użytkownicy” („Dopisz” albo „Zastąp”), z podglądem
  zmian przed zapisem i kopią `.bak` poprzedniej wersji. Usunięcie adresu z listy nie blokuje istniejącego konta.
- Jeden adres e-mail = jedno konto (unikalny indeks w bazie).
- Nieudane logowania i próby rejestracji wliczają się do limitu prób (10 na 15 minut na adres IP i login).

**Znane ograniczenie:** aplikacja nie wysyła maili, więc nie potwierdza, że rejestrującą się osobą jest właściciel
adresu. Ktoś, kto zna adres kolegi z listy, mógłby założyć konto przed nim. Gdy prawdziwy właściciel zgłosi
problem, admin usuwa takie konto, a właściciel zakłada je ponownie. Rozważane było logowanie przez Google
(firma ma Google Workspace), ale na razie zostajemy przy samych mailach i hasłach. Do ewentualnego powrotu
potrzebny będzie OAuth Client ID z firmowego Google Cloud.

## Tryb „Karty” (przesuwanie jak w Tinderze)

Na stronach „Zamów obiad” i „Zamówienia innych” jest przełącznik **Karty / Lista**. Wybór jest zapamiętany
w przeglądarce; na telefonie domyślne są karty, na komputerze lista.

- **Zamawianie:** jedna karta = jedno danie. Przesunięcie w prawo (♥ „Biorę”) wybiera danie, w lewo (✕ „Dalej”)
  pokazuje następne. Kolejność: dania główne dnia → zupy dnia → następny dzień → podsumowanie tygodnia.
  Przyciski „Bez dania” / „Bez zupy”, chipy Pn–Pt do przeskakiwania między dniami. Nic nie jest zapisywane
  do kliknięcia „Zapisz” (ten sam zapis i te same reguły co w liście).
- **Zamówienia kolegów:** jedna karta = jedna osoba z Twojego piętra i jej zamówienie. W prawo („Też to biorę”)
  od razu zamawia to samo na ten dzień (zwykły zapis zamówienia, z tymi samymi regułami i terminem).
- Obsługa palcem i myszą (Pointer Events, bez dodatkowych bibliotek), przyciskami ✕/♥ i strzałkami ←/→.

## Katalog dań (powtórki zamiast nowych dań)

Każde danie dostawcy istnieje w katalogu (`dishes`) **raz**. Pozycja menu na konkretny dzień (`menu_items`)
tylko na nie wskazuje (`dish_id`). Przy zapisie menu nazwa jest porównywana po normalizacji (małe litery,
pojedyncze spacje, bez kropki na końcu). „pierogi  RUSKIE.” w kolejnym tygodniu to to samo danie co
„Pierogi ruskie” sprzed tygodnia i dostaje nazwę z katalogu, czyli pisownię z pierwszego wystąpienia.
Stałe menu korzysta z tego samego katalogu.

W edytorze „Zmienne menu” pola podpowiadają dania z katalogu dostawcy, a pod każdym polem widać
„znane danie · było w menu N×” albo „nowe danie”. Po zapisie komunikat mówi, ile dań było znanych, a ile nowych.
Stare pozycje menu (sprzed katalogu) są łączone z katalogiem automatycznie przy starcie serwera.

## „Nie zjem – oddaję” (obiady do wzięcia)

1. Osoba z zamówieniem, która wie, że nie zje, klika na karcie dnia **„Nie zjem – oddaję”**. Działa to od dziś
   wzwyż i tylko po terminie zamówień. Przed terminem wystarczy zmienić albo usunąć zamówienie.
2. Obiad pojawia się w zakładce **„Obiady do wzięcia”** u wszystkich, **z każdego piętra**, z miejscem
   odbioru (piętro oddającego) i przyciskiem **„Biorę”**. To różni się od „Zamówień innych”, gdzie
   widać tylko własne piętro. Na pozostałych stronach jest krótki pasek „Są obiady do wzięcia (N) → Zobacz”,
   przy zakładce w menu jest licznik, a na telefonie kropka na ikonie ☰. Gdy pojawi się coś nowego, wyskakuje
   powiadomienie. Aplikacja sprawdza nowości co 30 s i po powrocie do karty przeglądarki.
3. Kto pierwszy kliknie „Biorę”, ten **zaklepuje** obiad. Serwer pilnuje tego jednym zapytaniem z warunkiem
   `status = 'available'`. Spóźnieni dostają „Ktoś był szybszy”.
4. Zaklepujący widzi „Zaklepany! Odbiór: piętro …”, a oddający „Twój obiad zaklepał(a) X”.
   Dopóki nikt nie zaklepał, oddający może kliknąć „Jednak jem”.

Zamówienie formalnie zostaje na osobie oddającej, bo dostawca przywozi je na jej piętro. Raport „Na piętro”
pokazuje przy niej „oddaje – do wzięcia” albo „oddany → Imię Nazwisko (piętro X)”, żeby wiadomo było,
kto odbierze obiad.

## Obiady z górki

Admin w zakładce „Obiady do wzięcia” dodaje nadwyżkę do rozdania, np. dodatkowe porcje od dostawcy. Podaje
dzień, danie (z podpowiedziami z menu tego dnia albo dowolny opis), **liczbę porcji**, miejsce odbioru
i opcjonalną notatkę. Pozycja pojawia się u wszystkich w sekcji „Z górki”, z paskiem „Zostało X z Y porcji”.

- Każdy może zaklepać **jedną porcję** z danej pozycji. Gdy porcje się skończą, pojawia się „Wszystko rozdane”.
- „Rezygnuję” oddaje porcję z powrotem do puli.
- Admin widzi, kto zaklepał („Zaklepali: …”). Nie może zmniejszyć liczby porcji poniżej liczby zaklepanych.
  Może usunąć pozycję, np. gdy dodał ją przez pomyłkę.

## Zamówienia innych

Każdy zalogowany pracownik ma stronę „Zamówienia innych”: wybiera dzień i widzi, kto **z jego piętra** co zamówił
(nazwisko i imię, danie główne, zupa) oraz ranking najczęściej zamawianych dań na tym piętrze. Zamówień z innych
pięter nie widać. Ograniczenie jest po stronie serwera (`GET /api/orders/day` zwraca tylko piętro zalogowanej
osoby), więc nie da się go obejść ręcznym zapytaniem. Całą firmę widzi admin w raporcie „Na piętro”.
Strona nie pokazuje e-maili. Zamówienia są widoczne od razu po zapisaniu, także przed terminem.

## Eksport do Excela

W „Podsumowaniu” admin pobiera **osobny plik `.xlsx` dla każdego dostawcy**, który ma zamówienia w wybranym okresie
(domyślnie wybrany tydzień, maksymalnie ok. 3 miesiące). Każdy dostawca ma swój przycisk z liczbą porcji.

- **Bez danych osobowych:** w pliku nie ma nazwisk, e-maili ani loginów. Plik można wysłać restauracji.
- **Arkusz na każdy dzień** (np. „poniedziałek 07.12”) z trzema kolumnami: **Danie | Ilość | Piętro**,
  posortowany po piętrze. Dodatkowe porcje admina mają w kolumnie „Piętro” wpis „dodatkowe porcje”.
- Pliki generuje serwer: `GET /api/admin/export/suppliers?from&to` zwraca listę dostawców,
  `GET /api/admin/export?supplierId&from&to` zwraca plik. Używana jest biblioteka `exceljs`.

## Święta państwowe

W polskie święta państwowe (dni ustawowo wolne) **nie da się zamawiać**. Aplikacja liczy je sama
(`server/src/holidays.js`), bez konfiguracji:
- **stałe:** 1.01, 6.01, 1.05, 3.05, 15.08, 1.11, 11.11, 24.12 (od 2025 r.), 25.12, 26.12,
- **ruchome:** Wielkanoc i Poniedziałek Wielkanocny, Zielone Świątki, Boże Ciało (liczone od daty Wielkanocy).

W taki dzień:
- menu nie ma dań, także stałych, a serwer odrzuca zamówienie z komunikatem „to święto”,
- pracownik widzi kartę „Święto: …”, a licznik „zamówione dni: X / N” pomija święta,
- admin nie zapisze menu na święto, dania rozpoznane z maila na ten dzień są pomijane z ostrzeżeniem,
  a obiadów z górki na święto nie da się dodać,
- raporty pokazują, że to święto.

Dodatkowe dni wolne firmy (np. „długi weekend”) nie są obsługiwane, ale można je dopisać jako listę
w pliku albo w panelu admina.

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
| Fonty i kolory | Jak na forcom.eu: Space Grotesk (nagłówki) i Inter (tekst) z pakietów `@fontsource` (bez Google Fonts), zieleń Forcom `#1b9363`, logo z forcom.eu |
| AI (rozpoznawanie menu) | lokalnie: Ollama + `qwen2.5:3b`; opcjonalnie Claude przez `@anthropic-ai/sdk`; schemat odpowiedzi w `zod` |

## Model danych

```
users            id, login, first_name, last_name, email, floor, role, password_hash, active
sessions         token, user_id, expires_at
suppliers        id, name, email, phone, active
dishes           id, supplier_id, category, name, name_key   -- katalog: jedno danie dostawcy = jeden rekord
menu_items       id, supplier_id, dish_id, description, category [main|soup], menu_type [weekly|fixed],
                 date (weekly), weekday (fixed: NULL = codziennie), week_parity [all|even|odd], position, active
giveaways        id, user_id, date, status [available|claimed], claimed_by, created_at, claimed_at
surplus_meals    id, date, description, quantity, pickup, note, created_by   -- obiady z górki (admin)
surplus_claims   surplus_id, user_id, claimed_at                             -- jedna porcja na osobę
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
