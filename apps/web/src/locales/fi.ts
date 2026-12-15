import { i18nResources } from "@tietokilta/ilmomasiina-client/dist/locales/index";

const ilmo = i18nResources.fi.public;

/**
 * Finnish localizations in nested structure for next-intl.
 */
const fi = {
  action: {
    Back: "Takaisin",
    Close: "Sulje",
    "Go to next page": "Siirry seuraavalle sivulle",
    "Go to previous page": "Siirry edelliselle sivulle",
    "More pages": "Lisää sivuja",
    Next: "Seuraava",
    Open: "Avaa",
    Previous: "Edellinen",
    "Read more": "Lue lisää",
    "Read more about {something}": "Lue lisää tapahtumasta {something}",
    "Sign up": "Ilmoittaudu",
    "Skip to main content": "Siirry pääsisältöön",
    "Toggle menu": "Avaa valikko",
  },
  error: {
    "Something went wrong": "Jotain meni pieleen",
    errorWithId:
      "Oho, nyt meni jotain pieleen. Ota yhteyttä sivuston ylläpitäjään. Virheen tunniste on",
    "Try again": "Yritä uudelleen",
  },
  errors: {
    "ilmomasiina-event-not-found": "Tapahtumaa ei löytynyt, tarkista osoite.",
    "ilmomasiina-fetch-fail":
      "Ilmomasiinassa tapahtui virhe. Yritä myöhemmin uudelleen.",
    "ilmomasiina-ilmo-missing-quota-id":
      "Virheellinen pyyntö, yritä uudelleen.",
    "ilmomasiina-signup-not-found":
      "Ilmoittautumista ei löytynyt, tarkista osoite.",
    "ilmomasiina-unknown-error":
      "Ilmomasiinassa tapahtui virhe. Yritä myöhemmin uudelleen.",
    "ilmomasiina-validation-failed": "Validointi epäonnistui. Tarkista lomake.",
    "pakuvaraus-fetch-fail":
      "Pakuvarauspalveluun ei saatu yhteyttä. Yritä myöhemmin uudelleen.",
    "pakuvaraus-reservation-not-found":
      "Varausta ei löytynyt. Tarkista osoite.",
    ilmo: {
      code: {
        BadSession: "Istunto on vanhentunut. Kirjaudu uudelleen.",
        EditConflict: "Muokkausristiriita. Yritä uudelleen.",
        WouldMoveSignupsToQueue: "Ilmoittautumisia siirrettäisiin jonoon.",
        WrongOldPassword: "Väärä vanha salasana.",
        SignupsClosed: "Ilmoittautuminen on suljettu.",
        NoSuchQuota: "Kiintiötä ei löytynyt.",
        NoSuchSignup: "Ilmoittautumista ei löytynyt.",
        BadEditToken: "Virheellinen muokkaustunniste.",
        CannotDeleteSelf: "Et voi poistaa itseäsi.",
        InitialSetupNeeded: "Alustava asetus tarvitaan.",
        InitialSetupAlreadyDone: "Alustava asetus on jo tehty.",
        SignupValidationError: "Ilmoittautumisen validointi epäonnistui.",
        EventValidationError: "Tapahtuman validointi epäonnistui.",
        FST_ERR_VALIDATION: "Validointi epäonnistui.",
        OnlinePaymentsDisabled:
          ilmo["editSignup.paymentError.OnlinePaymentsDisabled.description"],
        SignupAlreadyPaid:
          ilmo["editSignup.paymentError.SignupAlreadyPaid.description"],
        PaymentNotRequired:
          ilmo["editSignup.paymentError.PaymentNotRequired.description"],
        PaymentInProgress:
          ilmo["editSignup.paymentError.PaymentInProgress.description"],
        PaymentNotFound:
          ilmo["editSignup.paymentError.PaymentNotFound.description"],
        PaymentNotComplete:
          ilmo["editSignup.paymentError.PaymentNotComplete.description"],
        PaymentRateLimited:
          ilmo["editSignup.paymentError.PaymentRateLimited.description"],
        DefaultPaymentError:
          ilmo["editSignup.paymentError.default.description"],
        SignupInQueue:
          ilmo["editSignup.paymentError.SignupInQueue.description"],
        SignupNotConfirmed: "Ilmoittautumista ei ole vahvistettu.",
      },
      fieldError: {
        missing: "Tämä kenttä on pakollinen.",
        wrongType: "Virheellinen tyyppi.",
        tooLong: "Liian pitkä arvo.",
        invalidEmail: "Virheellinen sähköpostiosoite.",
        notANumber: "Arvon tulee olla numero.",
        notAnOption: "Virheellinen valinta.",
        duplicateOption: "Kentän vastaus sisältää monta samaa valintaa.",
      },
    },
  },
  generic: {
    Page: "Sivu",
    Version: "Versio",
  },
  heading: {
    "Main navigation": "Päävalikko",
    "Upcoming events": "Tulevat tapahtumat",
  },
  infoscreen: {
    Menus: "Ruokalistat",
    allergens:
      "A+ = Sisältää Allergeenejä | L = Laktoositon | VL = Vähälaktoosinen | G = Gluteeniton | M = Maidoton | O+ = Sisältää valkosipulia | VV = Vegaaninen",
    Buses: "Bussit",
    "Raide-Jokeri": "Raide-Jokeri",
    Metro: "Metro",
    "Aalto-university": "Aalto-yliopisto",
  },
  invoicegenerator: {
    "Invoicer name": "Laskuttajan nimi",
    "Invoicer email": "Laskuttajan sähköpostiosoite",
    "Phone number": "Puhelinnumero",
    Subject: "Aihe",
    Description: "Perustelut",
    "Cost pool": "Valitse minkä toimikunnan/toiminnan kulu tämä on",
    "Cost pool placeholder": "Valitse",
    "Cost pool help": "Jos et tiedä niin vastaa Tuntematon",
    "Bank account number": "Pankkitilin numero (IBAN)",
    Date: "Päiväys",
    Submit: "Lähetä",
    "Street name": "Katuosoite",
    City: "Kaupunki",
    "Postal code": "Postinumero",
    Product: "Tuote",
    Quantity: "Määrä",
    Unit: "Yksikkö",
    "Unit price": "Yksikköhinta",
    "Total price": "Yhteensä",
    Attachment: "Liite",
    "Change file": "Vaihda",
    Attachments: "Liitteet",
    "Missing attachment": "Valitse tiedosto tai poista liite.",
    "Empty attachment": "Tiedosto on tyhjä. Valitse toinen tiedosto.",
    "Unsupported attachment":
      "Valitse JPG-, PNG-, GIF-, SVG- tai PDF-tiedosto.",
    "Checking attachment": "Tarkistetaan kuvaa…",
    "Sending invoice": "Lähetetään laskua…",
    "Error ID": "Virhetunnus",
    "Error help":
      "Jos pyydät apua, liitä mukaan virhetunnus tai kopioidut virhetiedot.",
    "Report time": "Aika",
    "Report error": "Virhe",
    "Report device": "Selain ja käyttöjärjestelmä",
    "Report version": "Versio",
    "Report rows": "Laskurivejä",
    "Report files": "Liitteitä",
    "Report online": "verkkoyhteys",
    "Report offline": "ei verkkoyhteyttä",
    "Read failed": "luku epäonnistui",
    "Read succeeded": "luku onnistui",
    "Copy error details": "Kopioi virhetiedot",
    Copied: "Kopioitu",
    "Copy manually":
      "Kopiointi leikepöydälle ei onnistunut. Kopioi virhetiedot tästä.",
    "Rate limited":
      "Liian monta lähetysyritystä. Tietosi ovat yhä lomakkeella. Odota muutama minuutti ja yritä uudelleen.",
    "Unreadable image":
      "Kuvaa ei voi avata. Valitse toinen tiedosto tai tallenna kuva uudelleen JPG- tai PNG-muodossa.",
    Items: "Erittely",
    "Receipt/Product": "Kuitti/Tuote",
    "Too large": "Lasku on liian suuri. Pienennä liitteitä ja yritä uudelleen.",
    "Price required": "Anna hinta.",
    "Price format": "Anna hinta numeroina, esimerkiksi 12,34.",
    "Price ambiguous":
      "Kirjoita hinta ilman tuhaterottimia ja käytä kahta desimaalia.",
    "Price precision": "Käytä enintään kahta desimaalia.",
    "Price positive": "Hinnan on oltava suurempi kuin nolla.",
    "Price too high": "Yksikköhinta voi olla enintään 21 474 836,47 €.",
    "Submission failed":
      "Laskun lähetystä ei voitu vahvistaa. Tietosi ovat yhä lomakkeella. Tarkista ennen uutta yritystä, saitko laskusta kopion sähköpostiisi.",
    "Sent invoice": "Lasku lähetetty",
    Remove: "Poista",
    Add: "Lisää",
    Address: "Osoite",
    Confirmation:
      "Vakuutan antamani tiedot oikeiksi ja olen tarkistanut, että kuvat kuiteista ovat selkeitä.",
    "Invoicer information": "Laskuttajan tiedot",
  },
  vanreservation: {
    Availability: "Varaustilanne",
    timezoneNote: "Kaikki ajat ovat Suomen aikaa.",
    Loading: "Ladataan varauskalenteria…",
    availabilityFailed:
      "Varauskalenterin lataaminen epäonnistui. Yritä hetken kuluttua uudelleen.",
    Reserved: "Varattu",
    "Guild use": "Killan käyttö",
    Pending: "Odottaa",
    "Pending approval": "Odottaa vahvistusta",
    "Your selection": "Valittu",
    "Reservation time": "Varauksen aika",
    Starts: "Alkaa",
    Ends: "Päättyy",
    overlapWarning:
      "Aika menee päällekkäin toisen varauksen kanssa, joten pyyntö todennäköisesti hylätään.",
    "Your details": "Omat tiedot",
    "Full name": "Koko nimi",
    Email: "Sähköposti",
    "Phone number": "Puhelinnumero",
    Address: "Osoite",
    internal: "Varaus on killan käyttöön",
    internalHelp:
      "Toimikunnan tai killan tapahtuman käyttöön, ei omaan käyttöösi.",
    usedOutsideFinland: "Pakulla ajetaan Suomen ulkopuolella",
    Submit: "Lähetä varauspyyntö",
    fieldError: {
      required: "Tämä kenttä on pakollinen.",
      tooLong: "Teksti on liian pitkä.",
      invalidEmail: "Anna kelvollinen sähköpostiosoite.",
      invalidPhone: "Anna kelvollinen puhelinnumero.",
      invalidTime: "Anna kelvollinen päivämäärä ja kellonaika.",
      startInPast: "Alkamisaika on jo mennyt.",
      endBeforeStart: "Päättymisajan pitää olla alkamisajan jälkeen.",
    },
    formError: {
      overlap: "Paku on jo varattu tuolle ajalle. Valitse toinen aika.",
      validation: "Tarkista merkityt kentät.",
      unknown:
        "Pyynnön lähettäminen epäonnistui. Yritä hetken kuluttua uudelleen.",
    },
    "Request sent": "Varauspyyntö lähetetty",
    requestSentDescription:
      "Pyyntö numero {id} odottaa pakuvastaavan hyväksyntää. Lähetimme osoitteeseen {email} linkin, jolla voit katsoa ja perua varauksen.",
    "Make another reservation": "Tee toinen varaus",
    status: {
      pending: "Odottaa hyväksyntää",
      approved: "Hyväksytty",
      cancelled: "Peruttu",
    },
    statusDescription: {
      pending: "Pakuvastaava ei ole vielä hyväksynyt pyyntöä.",
      approved: "Pakuvastaava on hyväksynyt varauksen.",
      cancelled: "Varaus on peruttu, ja sen aika on taas vapaa.",
    },
    "Van reservation": "Pakuvaraus",
    "Van reservation {id}": "Pakuvaraus #{id}",
    Use: "Käyttö",
    "Personal use": "Oma käyttö",
    Status: "Tila",
    "Cancel reservation": "Peru varaus",
    cancelConfirmation:
      "Perutaanko varaus? Perumista ei voi kumota. Jos haluat muuttaa aikaa, peru varaus ja tee uusi.",
    "Yes, cancel the reservation": "Kyllä, peru varaus",
    "Keep the reservation": "Säilytä varaus",
    cancelFailed: "Peruminen epäonnistui. Yritä hetken kuluttua uudelleen.",
    "To van reservation": "Pakuvaraukseen",
  },
  ilmomasiina: {
    form: {
      "You are in queue at position {position}":
        "Olet jonossa sijalla {position}.",
      "You are in the open quota at position {position}/{quotaSize}":
        "Olet avoimessa kiintiössä sijalla {position}/{quotaSize}.",
      "You are in the quota {quotaName} at position {position}":
        "Olet kiintiössä {quotaName} sijalla {position}.",
      "You are in the quota {quotaName} at position {position}/{quotaSize}":
        "Olet kiintiössä {quotaName} sijalla {position}/{quotaSize}.",
      fieldError: {
        missing: "Tämä kenttä on pakollinen.",
        wrongType: "Kentän vastaus on väärää tyyppiä. Kokeile päivittää sivu.",
        tooLong: "Kentän vastaus on liian pitkä.",
        invalidEmail:
          "Sähköpostiosoite on virheellinen. Syötä sallittu sähköpostiosoite.",
        notANumber: "Kentän vastauksen tulee olla numero.",
        notAnOption:
          "Kentän vastaus ei ole sallituissa vaihtoehdoissa. Kokeile päivittää sivu.",
        duplicateOption: "Kentän vastaus sisältää monta samaa valintaa.",
      },
      optional: "valinnainen",
      "Shown in the public list of sign ups":
        "Näytetään julkisessa osallistujalistassa",
      "Note: Sign up integration is in beta, if you encounter any issues you can sign up directly on the event page: {eventUrl}":
        "Huomio: Ilmoittautuminen suoraan sivuilla on beta-vaiheessa, jos kohtaat ongelmia voit ilmoittautua tapahtuman sivulla ilmomasiinassa: {eventUrl}",
      "First name": "Etunimi",
      "Last name": "Sukunimi",
      Email: "Sähköposti",
      "Show name in the public list of sign ups":
        "Näytä nimi julkisessa osallistujalistassa",
      Submit: "Tallenna",
      Update: "Päivitä",
      "Edit sign up": "Muokkaa ilmoittautumista",
      "Delete sign up": "Poista ilmoittautuminen",
      "Sign up saved": "Ilmoittautuminen tallennettu!",
      "You can edit your sign up or delete it later from this page, which will be sent to your email in the confirmation message":
        "Voit muokata ilmoittautumistasi tai poistaa sen myöhemmin tästä osoitteesta, joka lähetetään sähköpostiisi vahvistusviestissä.",
      "Your signup cannot be changed anymore as the signup for the event has closed":
        "Ilmoittautumistasi ei voi enää muokata tai perua, koska tapahtuman ilmoittautuminen on sulkeutunut.",
      deleteConfirmation:
        "Oletka varma, että haluat poistaa ilmoittautumisesi tapahtumaan {eventTitle}? Jos poistat ilmoittautumisesi, menetät paikkasi jonossa.",
      actionCannotBeUndone: "Tätä toimintoa ei voi perua.",
      Cancel: "Peruuta",
      uneditablePaidQuestion: ilmo["editSignup.uneditablePaidQuestion"],
    },
    payment: {
      "Payment information": "Maksutiedot",
      infoMessage: "Maksaminen tapahtuu erillisten ohjeiden mukaisesti.",
      pay: "Maksa",
      status: {
        pending: ilmo["editSignup.payment.status.pending"],
        paid: ilmo["editSignup.payment.status.paid"],
        refunded: ilmo["editSignup.payment.status.refunded"],
        inQueue: ilmo["editSignup.payment.status.inQueue"],
      },
      processing: "Käsitellään...",
      error: "Virhe maksun yhteydessä. Yritä uudelleen.",
    },
    headers: {
      Starts: "Alkaa",
      "Sign up time": "Ilmoittautumisaika",
      Category: "Kategoria",
      Quota: "Kiintiö",
      Ends: "Loppuu",
      Name: "Nimi",
      Location: "Paikka",
      Price: "Hinta",
      Position: "Sija",
      Product: "Tuote",
    },
    "Sign up": "Ilmoittautuminen",
    Signups: "Ilmoittautuneet",
    "Signed up count": "Ilmoittautuneita",
    "No signup": "Ei ilmoittautumista",
    Hidden: "Piilotettu",
    Unconfirmed: "Vahvistamaton",
    "Open quota": "Avoin kiintiö",
    "In queue": "Jonossa",
    Queue: "Jonossa",
    Category: "Kategoria",
    Location: "Paikka",
    Starts: "Alkaa",
    Ends: "Loppuu",
    Price: "Hinta",
    TotalPrice: "Yhteensä",
    Signup: "Ilmoittautuminen",
    Back: "Takaisin",
    path: {
      events: "tapahtumat",
      "all-events": "kaikki-tapahtumat",
    },
    "all-events": {
      "All events": "Kaikki tapahtumat",
    },
    "Event does not have signups": "Tapahtumaan ei voi ilmoittautua",
    "Signups have ended": "Ilmoittautuminen on päättynyt",
    "Signups open until {endDate}": "Ilmoittautuminen auki {endDate} asti",
    "Signups open on {startDate}": "Alkaa {startDate}",
    "Signup information is not public":
      "Ilmoittautumistiedot eivät ole julkisia.",
    "No signups yet": "Ei ilmoittautuneita vielä.",
    Position: "Sija",
    Name: "Nimi",
    Quota: "Kiintiö",
    "Signup time": "Ilmoittautumisaika",
    "In queue: {queueCount}": "Jonossa {queueCount}",
    "In queue: {queueCount} ({confirmedCount} confirmed)":
      "Jonossa {queueCount} ({confirmedCount} vahvistettu)",
    status: {
      "No signups yet": "Ei ilmoittautuneita vielä.",
      "Sign up starts on {startDate}": "Ilmoittautuminen alkaa {startDate}",
      "Sign up starts {startDate}": "Ilmo alkaa {startDate}",
      "Open for sign ups until {endDate}":
        "Ilmoittautuminen auki {endDate} asti",
      "Sign up until {endDate}": "Ilmo auki {endDate} asti",
      "Sign up has ended": "Ilmoittautuminen on päättynyt",
      "Sign ups are not public": "Ilmoittautumistiedot eivät ole julkisia.",
      "{queueCount} in the queue ({confirmedCount} confirmed)":
        "Jonossa {queueCount} ({confirmedCount} vahvistettu)",
      "This event does not have sign ups": "Tapahtumaan ei voi ilmoittautua",
    },
    Events: "Tapahtumat",
    "Subscribe to calendar": "Tilaa kalenteri",
    "Copying to clipboard": "Kopioidaan leikepöydälle",
    "Copied to clipboard": "Kopioitu leikepöydälle",
    "Browse old events": "Selaa vanhoja tapahtumia",
  },
  "not-found": {
    "To front page": "Etusivulle",
    "To event list": "Tapahtumalistaukseen",
    "Page not found": "Sivua ei löytynyt",
    "Event not found": "Tapahtumaa ei löytynyt",
    "Sign up not found": "Ilmoit­tau­tumista ei löytynyt",
    "Reservation not found": "Varausta ei löytynyt",
    pageNotFoundDescription:
      "Sivua ei löytynyt. Tarkista osoite tai palaa etusivulle.",
    eventNotFoundDescription:
      "Tapahtumaa ei löytynyt. Tarkista osoite tai palaa tapahtumalistaukseen.",
    signupNotFoundDescription:
      "Ilmoittautumista ei löytynyt tai muokkaustunniste oli väärin. Tarkista osoite tai palaa tapahtumalistaukseen.",
    reservationNotFoundDescription:
      "Varausta ei löytynyt. Tarkista vahvistusviestissä oleva linkki.",
  },
  weeklyNewsletter: {
    "AYY & Aalto": "AYY & Aalto",
    "Bottom Corner": "Pohjanurkkaus",
    Calendar: "Kalenteri",
    Guild: "Kilta",
    Later: "Myöhemmin",
    "Next week": "Ensi viikolla",
    "old weekly newsletters": "vanhoja viikkotiedotteita",
    Other: "Muu",
    Read: "Lue",
    "This week": "Tällä viikolla",
    "Sign ups open this week": "Tällä viikolla avoinna olevat ilmoittautumiset",
    title: "Viikkotiedotteet",
    path: "viikkotiedotteet",
    "To sign up": "Ilmoittautumiseen",
    "for event": "tapahtumalle",
  },
  calendar: {
    Week: "Viikko",
    "Work Week": "Työviikko",
    Day: "Päivä",
    Month: "Kuukausi",
    Today: "Tänään",
    Previous: "Edellinen",
    Next: "Seuraava",
  },
  metadata: {
    title: "Tietokilta",
    template: "%s - Tietokilta",
    description: "Tietokilta ry:n kotisivut",
  },
} as const;

export default fi;
