---
name: dev-failover
description: Veiled utviklere gjennom bygging av failover til dev-miljøer. Gi erfarne utviklere byggekommandoen direkte, og hjelp med oppsett og feilsøking ved behov. Bruk når noen ber om å bygge, laste opp, rulle ut eller feilsøke failover i dev.
---

# Failover i dev

## Samtaleflyt

Vis bare neste relevante steg. Kommandoene i oppslagsdelen er eksempler for agenten, ikke en sjekkliste som skal presenteres samlet. Vent på utviklerens svar eller resultat før du går videre.

### 1. Avklar behovet

Før du undersøker filer eller gir kommandoer, bruk spørsmålsverktøyet til å spørre om:

- Oppsettet er klart: "Alt er klart", "Hjelp med oppsett" eller "Usikker".
- Miljø: dev1, dev2 eller dev3.
- OS: Windows, macOS eller Linux. Det avgjør hvilken terminal eller hvilket skall utvikleren bruker.

Ikke spør på nytt om opplysninger utvikleren allerede har gitt.

### 2a. Alt er klart

Les relevante kilder i repoet, tilpass byggekommandoen til miljøet og skallet, og gi utvikleren kommandoen fra «Bygging og opplasting». Be utvikleren kjøre den fra roten av repoet, i terminalen der hemmelighetene er eksportert.

Ikke krev variabelkontroll, verktøykontroll, pakketest eller nytt oppsett først. Vent på resultatet fra byggingen. Ved feil, gå til relevant punkt i oppslagsdelen.

### 2b. Hjelp med oppsett eller usikker

Gi først bare kommandoen fra «Kontroller miljøvariabler», tilpasset valgt miljø og skall. Den skal vise om variabler er satt eller mangler, men aldri verdiene.

- Hvis begge variablene er satt, gå direkte til 2a. Dette bekrefter bare at verdiene finnes, ikke at autentisering eller resten av oppsettet fungerer.
- Hvis noe mangler, spør hvilke variabler som mangler, med mindre dette allerede fremgår av svaret. Hjelp med én manglende variabel om gangen fra «GitHub PAT» eller «Tjenestehemmelighet for XP». Vis bare det relevante kommandoeksemplet.
- Når de manglende variablene er satt i byggeterminalen, gå til 2a.

Hvis utvikleren allerede har meldt om et konkret problem, for eksempel manglende gcloud eller Docker, løs det med relevant punkt i oppslagsdelen før bygging. Ikke krev at utvikleren går gjennom andre oppsettssteg uten grunn.

### 3. Følg opp bygging og eventuell utrulling

Vent på resultatet. Ved feil, be om feilmeldingen med sensitive opplysninger fjernet, og ta én relevant kontroll eller retting om gangen. Ikke gjenta uendrede kommandoer som allerede har feilet.

Etter vellykket bygging og opplasting, veiled videre til «Utrulling» hvis utvikleren ønsker å rulle ut. Ikke vis utrullingskommandoer før dette er aktuelt.

## Regler for agenten

### Sikkerhet

Utvikleren kjører kommandoene i sin egen terminal. Ikke bygg, last opp, rull ut, autentiser eller les hemmeligheter på utviklerens vegne. Ikke opprett commits eller gjør endringer i kode.

Be aldri om tokenverdier eller andre hemmeligheter. Ikke les filer med hemmeligheter eller omgå regler som utelukker innhold fra innsyn. Be bare om variabelnavn, status og feilmeldinger med sensitive opplysninger fjernet.

### Kilder i repoet

Les gjeldende versjoner ved behov, før du tilpasser kommandoer. Ikke presenter kildelisten som oppgaver for utvikleren:

- `README.md`, avsnittet om failover.
- `package.json`, kjøremiljø, pakkebehandler og skriptet `build-and-push-dev-failover`.
- `.failover/build-dev-failover-image.sh`.
- `.failover/Dockerfile.failover` og `.failover/.npmrc`.
- `.github/workflows/deploy-failover.dev.yml`.

## Oppslagsdel – bruk bare ved behov

Eksemplene nedenfor bruker Bash eller Zsh. Tilpass til utviklerens skall før du viser dem. På Windows må du avklare om utvikleren bruker for eksempel WSL eller Git Bash; ikke gi Bash-kommandoer som om de var PowerShell-kommandoer.

### Kontroller miljøvariabler

Vis bare denne kontrollen i steg 2b. Eksemplet gjelder dev1; bytt til `NAV_ENONICXP_DEV2` eller `NAV_ENONICXP_DEV3` for andre miljøer:

```sh
if test -n "$GITHUB_PAT"; then printf 'GITHUB_PAT: satt\n'; else printf 'GITHUB_PAT: mangler\n'; fi
if test -n "$NAV_ENONICXP_DEV1"; then printf 'NAV_ENONICXP_DEV1: satt\n'; else printf 'NAV_ENONICXP_DEV1: mangler\n'; fi
```

### Forutsetninger

Bruk listen til å finne relevant hjelp, ikke som en obligatorisk gjennomgang før bygging:

- En kjørende Docker-motor med Buildx.
- Node og pnpm som samsvarer med `package.json`; ikke følg oppgraderingsvarsler som ikke er relevante for oppgaven.
- Google Cloud CLI og rettigheter til å hente basis-images og laste opp til GAR-repoet.
- En aktiv naisdevice-tilkobling for tilgang til XP i dev.
- `GITHUB_PAT` for GitHub Packages og tjenestehemmeligheten for det valgte miljøet: `NAV_ENONICXP_DEV1`, `NAV_ENONICXP_DEV2` eller `NAV_ENONICXP_DEV3`.
- GitHub-rettigheter til å starte arbeidsflyten for utrulling. Kommandolinjeverktøyet `gh` er valgfritt; Actions-grensesnittet kan også brukes.

### GitHub PAT

Bruk dette bare hvis `GITHUB_PAT` mangler eller GitHub Packages gir autentiseringsfeil.

Forklar at tokenet for pakkenedlasting er separat fra GAR-autentisering og tjenestehemmeligheten for XP.

Hvis utvikleren allerede har et egnet token, hjelp bare med å sette miljøvariabelen. Hvis tokenet mangler eller må rettes, bruk de relevante stegene nedenfor, ett om gangen:

1. Åpne https://github.com/settings/tokens og opprett eller kontroller et **personal access token (classic)**. En finmasket PAT støtter ikke autentisering mot GitHub Packages.
2. Velg `read:packages`, sett en passende utløpsdato og kontroller at kontoen har tilgang til de nødvendige pakkene.
3. Nav krever SSO, så husk å bruke tokenets **Configure SSO**-valg for å autorisere det for organisasjonen. Dette er ofte grunnen til at en ellers gyldig token ikke fungerer med GitHub Packages.
4. Last tokenet inn i den samme terminalen som brukes til bygging. Bruk helst en godkjent integrasjon med en hemmelighetsbehandler. Ikke lagre det i repoet, lim det inn i chatten eller skriv selve tokenverdien i skallhistorikken.

Vis dette eksemplet hvis utvikleren trenger hjelp til å sette variabelen i Bash eller Zsh:

```sh
printf 'GitHub PAT (classic, read:packages): '
read -rs GITHUB_PAT
export GITHUB_PAT
printf '\n'
```

### Tjenestehemmelighet for XP

Bruk dette bare hvis hemmeligheten for valgt miljø mangler eller XP gir autentiseringsfeil.

Utvikleren kan hente tjenestehemmeligheten fra Nais Console under "Secrets", for eksempel "nav-enonicxp-dev1", gjennom teamets godkjente prosess. Ikke foreslå å opprette et erstatningstoken. Vis bare eksemplet for valgt miljø, her dev1:

```sh
printf 'Tjenestehemmelighet for dev1: '
read -rs NAV_ENONICXP_DEV1
export NAV_ENONICXP_DEV1
printf '\n'
```

Bruk den tilsvarende variabelen for dev2 eller dev3. Bare hemmeligheten for det valgte miljøet er nødvendig.

### Google-autentisering

Bruk dette bare hvis utvikleren trenger hjelp med gcloud eller får autentiseringsfeil mot GAR.

Følg [Nais-dokumentasjonen for installasjon og autentisering med gcloud](https://docs.nais.io/operate/how-to/command-line-access/#install-gcloud). Oppsett av Kubernetes-verktøy og klyngetilgang er ikke nødvendig for å bygge og laste opp failover-imaget.

Konfigurer i tillegg Docker til å bruke gcloud for GAR-registeret hvis dette ikke allerede er satt opp:

```sh
gcloud auth configure-docker europe-north1-docker.pkg.dev
```

Ikke anta at autentisering gir rettigheter til repoet. Hvis tilgang nektes, be utvikleren kontrollere den valgte kontoen og be om nødvendig tilgang gjennom teamet.

### Verktøy og nettverk

Bruk dette ved feil som tyder på manglende verktøy eller feil versjon. Vis bare den relevante kommandoen, ikke hele blokken:

```sh
node --version
pnpm --version
docker info
docker buildx version
```

Ved tilkoblingsfeil mot XP, be utvikleren kontrollere at naisdevice er tilkoblet og at riktig dev-miljø er valgt.

### Test tilgang til GitHub Packages

Bruk denne testen ved autentiserings- eller nettverksfeil mot GitHub Packages, ikke som et fast steg før bygging. Den tester den konkrete pakken uten å skrive ut tokenet eller legge det i kommandolinjeargumentene til curl:

```sh
printf 'header = "Authorization: Bearer %s"\n' "$GITHUB_PAT" |
  curl --config - --silent --show-error \
    --output /dev/null --write-out 'HTTP %{http_code}\n' \
    'https://npm.pkg.github.com/@nais%2Fapm'
```

Forvent HTTP 200. Løs autentiserings- eller nettverksfeil før du starter hele bygget. Dette kontrollerer tilgang til metadata, ikke alle avhengigheter eller tilgangen til XP.

### Bygging og opplasting

Dette er neste steg når utvikleren sier at alt er klart, eller variablene er satt og eventuelle kjente oppsettsproblemer er løst. Vis byggekommandoen, ikke hele oppslagsdelen. Sett inn det valgte miljøet; dette eksemplet gjelder dev1:

```sh
APP_ENV=dev1
IMAGE_TAG="$APP_ENV-failover-$(date +%Y%m%d-%H%M%S)"

pnpm run build-and-push-dev-failover -- \
  --app_env="$APP_ENV" \
  --image_tag="$IMAGE_TAG"
```

Bygget kjøres lokalt fordi arbeidsflyter som kjører hos GitHub, ikke når de nødvendige XP-tjenestene i dev. Det bygges for `linux/amd64`, og deretter lastes imaget opp til:

```text
europe-north1-docker.pkg.dev/nais-management-233d/navno/nav-enonicxp-frontend
```

README anslår 15–20 minutter, men varigheten avhenger av innholdet og maskinen. Antall stier er ikke fast: `packages/nextjs/src/utils/fetch/fetch-prerender-paths.ts` henter stier fra XP-tjenesten `sitecontentPaths` og inkluderer `/`.

Krev at utskriften viser vellykket bygging og opplasting før du går videre. Det gjeldende skallskriptet forsøker opplasting selv etter et mislykket bygg; den siste utskriften eller avslutningskoden alene beviser ikke at bygget var vellykket. En opplasting kan også vise til en utdatert lokal tagg.

Kopier digest fra den vellykkede opplastingen, uten prefikset `sha256:`. Ikke bruk image-taggen eller Docker-image-ID-en som digest.

Den eksisterende Dockerfile-filen sender hemmeligheter som byggeargumenter. Ikke hev at dette beskytter hemmelighetene, og ikke be utviklere dele byggekommandoer, logger, image-historikk eller cache-eksporter uten at hemmeligheter er sladdet.

### Utrulling

Bruk Actions-grensesnittet: **Deploy failover image to dev**, velg riktig gren og miljø, og oppgi digest uten `sha256:`.

Alternativt, etter at `gh auth status` er vellykket:

```sh
gh workflow run deploy-failover.dev.yml \
  --repo navikt/nav-enonicxp-frontend \
  -f app_env="$APP_ENV" \
  -f digest=LIM_INN_DIGEST_UTEN_SHA256_PREFIKS
```

Dette starter arbeidsflyten. Legg bare til `--ref GREN` hvis en annen gren skal brukes. Arbeidsflyten legger selv til `sha256:`. Kontroller at arbeidsflyten fullføres uten feil; en vellykket oppstart betyr ikke at utrullingen er vellykket.

Direkte eksterne forespørsler til failover-ingressen er blokkert med vilje. Ikke tolk en nettleserfeil der som en mislykket utrulling. Ikke stopp XP-applikasjoner eller tøm cacher uten en uttrykkelig avtale om dev-miljøet og konsekvensene. Anbefal aldri å ta ned produksjon som en test.

### Feilsøking

- **GitHub Packages 401:** kontroller at PAT er av typen classic, utløpsdatoen, `read:packages`, pakketilgang og eventuell påkrevd SSO-autorisasjon. Test den konkrete pakken på nytt.
- **Pakketesten gir 200, men bygget gir fortsatt 401:** undersøk advarslene fra pnpm og Docker-konfigurasjonen. pnpm erstatter ikke variabelreferanser til påloggingsopplysninger i en prosjektlokal `.npmrc` som styres av repoet. Dockerfile-filen for failover må gjøre `.failover/.npmrc` tilgjengelig på brukernivå som `/root/.npmrc` under installasjonen og fjerne den etterpå. Å eksportere tokenet på nytt eller skrive selve tokenverdien i prosjektfilen løser ikke denne begrensningen. Se https://pnpm.io/npmrc.
- **Kontroll av leverandørkjedepolicy etterfulgt av feil ved henting av metadata:** løs den rapporterte autentiserings- eller nettverksfeilen først. Ikke deaktiver leverandørkjedekontroller eller endre låsefilen bare for å omgå feilen.
- **Autentiserings- eller rettighetsfeil i GAR:** skill dette fra GitHub Packages. Kontroller Google-autentisering, Dockers konfigurasjon for påloggingsopplysninger, kontorettigheter og hvilket register som feiler.
- **Opplastingen gir «tag does not exist»:** undersøk den foregående byggefeilen. Ikke rull ut eller prøv bare opplastingen på nytt før feilen er rettet.
- **Byggresultatet fra Buildx finnes bare i cache:** skriptets separate `docker push` krever at imaget finnes i det lokale Docker-lageret. Forklar at bygget trenger `--load` med det eksisterende enkeltplattformmålet `linux/amd64`, eller en bevisst løsning som laster opp direkte under bygging. Ikke kjør den samme feilende kommandoen uendret eller endre skriptet uten å si fra.
- **Feil ved henting fra XP:** kontroller naisdevice, det valgte miljøet, den tilhørende eksporterte tjenestehemmeligheten og at XP er tilgjengelig. Ikke eksponer hemmeligheten under feilsøkingen.

Hold veiledningen rettet mot den aktuelle feilen. Be om feilmeldinger med sensitive opplysninger fjernet, aldri påloggingsopplysninger.
