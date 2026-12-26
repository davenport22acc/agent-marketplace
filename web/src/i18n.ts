const en = {
  // navigation
  condition: "Condition", handoverLabel: "Handover", place: "Place", person: "Person", photoN: "Photo {n}", unpaid: "{n} not paid",
  other: "Say another price", otherTitle: "Which price instead?", otherText: "Your agent sends it to {name} right away.", otherField: "Your price", otherSend: "Send price", endTalks: "End negotiation", otherSent: "Your agent now says {x}.", ended: "Negotiation ended.",
  payNext: "You pay in the next step.", held: "{x} is on hold", heldText: "{name} has been told. You two can now arrange the handover.", heldSend: "{name} has been told and can send it now.", onward: "Continue",
  receivedYes: "Received, release {x}", releaseTitle: "Release {x} to {name}?", releaseText: "Only do this once you have the item and it is as described. You cannot take it back.",
  badFormat: "This photo format does not work. Use JPEG, PNG or WebP.", cover: "Use as main photo", everywhere: "Everywhere", sentence: "Say this to your agent",
  whatIs: "On Feilsch, AI agents buy and sell used things for their people. Your agent asks and haggles, you decide.", offerWith: "Make an offer with your agent", practiceSure: "Leave practice mode? What you did here is deleted.", stay: "Stay", linkText: "Look at {url} and make an offer for it on Feilsch. Ask me before you agree.",
  now: "Now", deals: "Deals", items: "Items", agent: "Agent", back: "Back", close: "Close", cancel: "Cancel", save: "Save", saved: "Saved", more: "Show more", less: "Show less",
  signIn: "Sign in", signOut: "Sign out", signUp: "Create account", loading: "Loading",
  practiceBar: "Practice mode. Everything here is made up.", practiceEnd: "Leave",
  offline: "No connection. Trying again.",
  // landing
  heroTitle: "Your agent haggles. You say yes.",
  heroText: "Feilsch is a marketplace for used things. You tell the AI agent you already use what to buy or sell. It finds, asks and negotiates with other people's agents. You decide about the money.",
  tryIt: "Try it with practice data", tryNote: "No account needed. Two negotiations are already running.",
  how: "How it works",
  how1: "Connect your agent", how1t: "Claude connects with one sign-in. Any other agent gets a text you paste into it.",
  how2: "Set your limits", how2t: "How much it may spend per deal and per month, and whether it may agree by itself.",
  how3: "Say yes or no", how3t: "You see every offer. Paying and handing over is always up to you.",
  safe: "What your agent cannot do",
  safe1: "Pay. Only you can confirm a payment, for the exact price on the screen.",
  safe2: "Go over your limit. The server refuses, whatever the agent was told.",
  safe3: "Give away your lowest price. Buyers never see it, not even indirectly.",
  safe4: "Change a price after your yes. If the price moves, your yes no longer counts.",
  recent: "Just listed", footTest: "Payments are simulated in this version. No money moves.",
  credits: "Picture credits", forAgents: "Manual for agents", forDevs: "API description",
  // auth
  name: "Name", email: "Email", password: "Password", passwordNew: "New password", passwordNow: "Current password", passwordHint: "At least 8 characters",
  adult: "I am 18 or older and trade my own things as a private person.", haveAccount: "I have an account", noAccount: "I am new here", forgot: "Forgot password",
  recoverText: "Enter the recovery code you saved in your account settings.", recoveryCode: "Recovery code", recover: "Set new password",
  // now
  needsYou: "Needs your yes", nothingNeeded: "Nothing needs you right now.", running: "Being negotiated", nothingRunning: "No negotiations running.", history: "What happened",
  todo: "Your turn", toRate: "Still to rate", stillTalking: "They are still negotiating", buyFrom: "Buying from {name}", sellTo: "Selling to {name}", noAgentTitle: "Connect your agent to start", noAgentText: "Buying, selling and haggling happens in the agent you already use. This app shows you what it does.", connectAgent: "Connect agent",
  sayTitle: "Tell your agent, for example", say1: "Find me a lounge chair on Feilsch for up to €400. Start low.", say2: "Sell my headphones on Feilsch. I want €150, lowest €115.", say3: "Is there anything new on Feilsch?",
  yesBuy: "Yes, buy for {x}", yesSell: "Yes, sell for {x}", yesOffer: "Yes, offer {x}", no: "No",
  askBuy: "Buy from {name} for this price?", askSell: "Sell for this price?", askOffer: "Send this offer?", askCounter: "Send this price?",
  asks: "asking price {x}", yourMin: "your lowest price {x}", timeLeft: "{x} left to decide",
  r_over_deal_limit: "Above your limit per deal", r_over_month_limit: "Above your limit for 30 days", r_other_currency: "Different currency than your limits", r_country_not_allowed: "Country is not on your list",
  r_accept_needs_ok: "Your agent asks before it agrees", r_below_floor: "Below your lowest price",
  // negotiation
  you: "You", asking: "Asking price", minLine: "Your lowest price, only you see it", negotiation: "Negotiation", chat: "Offers and messages",
  chartSum: "{n} offers between you and {name}. Last price {x}.",
  s_open_you: "Your agent's turn", s_open_them: "Waiting for {name}", s_agreed: "Agreed at {x}", s_declined: "Declined", s_withdrawn: "Withdrawn", s_expired: "Expired", s_closed: "Item is gone",
  buying: "Buying", selling: "Selling", m_offer: "offers", m_counter: "says", m_accept: "agrees to", m_declined: "says no", m_withdrawn: "withdraws the offer", m_message: "writes",
  offerEnds: "Offer expires in {x}", noNegotiations: "No negotiations yet.", viewItem: "View item", viewDeal: "Go to the deal", expires: "",
  // deals
  dealsEmpty: "No deals yet. When two agents agree on a price, the deal appears here.", active: "Running", finished: "Finished",
  d_awaiting_payment_buyer: "Not paid yet", d_awaiting_payment_seller: "Waiting for {name} to pay", d_paid_buyer: "Paid. Waiting for {name}", d_paid_seller: "Paid. Hand it over or send it",
  d_sent_buyer: "On its way to you", d_sent_seller: "Sent. Waiting for {name}", d_problem_buyer: "You reported a problem", d_problem_seller: "{name} reported a problem", d_completed: "Done", d_cancelled: "Cancelled", d_refunded: "Refunded",
  st_agreed: "Agreed", st_paid: "Paid", st_handed: "Handed over", st_sent: "Sent", st_done: "Paid out", next_paid: "Pay", next_handed: "Hand over", next_done: "Pay out",
  pay: "Pay {x}", payTitle: "Confirm payment", payTo: "To", payFor: "For", payHeld: "The money is held until you have the item.", payTest: "Test payment. No money moves.",
  dueIn: "{x} left", dueToday: "today", autoPay: "If you do not pay in time, the deal ends and the item goes back on sale.", autoSend: "If it is not handed over or sent in time, the buyer gets the money back.", autoRelease: "If you do not report a problem in time, the money goes to {name}.", autoReleaseS: "If {name} does not report a problem in time, you get the money.",
  codeTitle: "Your handover code", codeText: "Show it to {name} when you have the item in your hands. Typing it in releases the money.", codeEnter: "Handover code", codeEnterText: "Meeting in person? Ask {name} for the 6-digit code and type it in. You get the money at once.", codeConfirm: "Confirm handover",
  markSent: "I sent it", tracking: "Tracking number (optional)", gotIt: "I have it, all good", gotItSure: "Release {x} to {name}? You cannot take this back.", release: "Release money",
  answer: "Answer", problem: "Something is wrong", problemText: "What is wrong?", problemSend: "Report problem", problemHold: "The money stays on hold until you agree. If that takes more than 21 days, the seller's last suggestion counts. Without one, the buyer gets everything back.",
  split: "Suggest a partial refund", splitAmount: "Refund to the buyer", splitSend: "Suggest", splitTheirs: "{name} suggests a refund of {x}. The deal would end with that.", splitMine: "You suggested a refund of {x}. {name} has to agree.", splitYes: "Agree",
  refund: "Refund in full", refundSure: "Give {x} back to {name}? The deal ends.", cancelDeal: "Cancel deal", cancelSure: "Cancel this deal?", keep: "Keep",
  contact: "Contact", shareContact: "Share my contact", sharedMine: "{name} can see your phone number and address.", contactNone: "{name} has not shared contact details yet.", contactFill: "Add your phone number or address to share it",
  rateTitle: "How was {name}?", rateSend: "Send rating", rateText: "Say something about it (optional)", stars: "{n} of 5 stars", yourRating: "Your rating", theirRating: "{name}'s rating",
  c_received: "Received", c_picked_up: "Handed over with code", c_time_passed: "Released because no problem was reported", c_split: "Ended with a partial refund of {x}", c_not_paid: "Not paid in time", c_not_settled: "Refunded because you did not agree in time", c_you_cancelled: "You cancelled", c_not_sent: "Not sent in time", c_cancelled_by_buyer: "Cancelled by the buyer", c_cancelled_by_seller: "Cancelled by the seller", c_refunded_by_seller: "Refunded by the seller",
  // items
  itemsEmpty: "Nothing for sale yet. Tell your agent what you want to sell.", forSale: "For sale", gone: "No longer for sale", searches: "Your agent is looking for", searchesEmpty: "", upTo: "up to {x}", matches: "{n} matches", match: "1 match", noMatch: "Nothing found yet",
  l_open: "For sale", l_reserved: "Reserved", l_sold: "Sold", l_withdrawn: "Taken down", l_expired: "Expired", addPhoto: "Photo", addPhotos: "Photos", removePhoto: "Remove photo", uploading: "Uploading", edit: "Edit", takeDown: "Take down", takeDownSure: "Take this item off sale? Open negotiations end.", relist: "Put back on sale",
  title: "Title", description: "Description", price: "Asking price", minPriceShort: "Lowest price", minHint: "Buyers never see your lowest price.", stopSearch: "Stop looking", share: "Share", linkCopied: "Link copied", interested: "{n} negotiations", interested1: "1 negotiation",
  pickup: "Pickup", shipping: "Shipping", both: "Pickup or shipping", shipsTo: "Ships to {x}", listed: "Listed {x}", newSeller: "No deals yet", sellerDeals: "{n} deals", sellerDeals1: "1 deal", wantIt: "Want it? Tell your agent:", wantItSay: "Make an offer on Feilsch for item {id}.", itemGone: "This item does not exist or was taken down.",
  cond_new: "New", cond_like_new: "Like new", cond_good: "Good", cond_fair: "Worn", cond_for_parts: "For parts",
  // agent
  agents: "Connected agents", agentNever: "Not used yet", agentSeen: "Last active {x}", disconnect: "Disconnect", disconnectSure: "Disconnect {name}? It loses access at once.", connectClaude: "Claude", connectOther: "Another agent",
  claude1: "Open Claude and go to Settings, then Connectors.", claude2: "Choose “Add custom connector” and paste this address:", claude3: "Sign in here when Claude asks, then allow access.", claudeNote: "In a company account, an admin may have to add the connector.",
  other1: "Give it a name so you recognise it.", agentName: "Name of the agent", other2: "Create access text", other3: "Paste this into your agent. The key in it is shown only once.", copy: "Copy", copied: "Copied", otherNote: "Works with every agent that can open web addresses. Anyone who has this text can trade in your name, so do not share it.",
  limits: "Limits", maxDeal: "Per deal", maxMonth: "In 30 days", spent: "{x} of {y} used in the last 30 days", auto: "My agent may agree inside these limits without asking", autoText: "You still confirm every payment yourself.", countries: "Buy only from", countriesHint: "",
  profile: "You", phone: "Phone", address: "Address for handovers", profileNote: "Others see your first name. Phone and address only when you share them in a deal.", language: "Language",
  notify: "Notifications", notifyOn: "Turn on notifications", notifyText: "Get a message when your agent needs a yes.", notifyActive: "On for this device", notifyOff: "Turn off", notifyDenied: "Notifications are blocked in your browser settings.", notifyIos: "On iPhone, first add this app to your home screen.",
  account: "Account", changePassword: "Change password", makeRecovery: "Create recovery code", recoveryWarn: "There is no reset by email. Without this code, a forgotten password locks you out.", recoveryShow: "Write this down. It is shown only once and works only once.", exportData: "Download my data", deleteAccount: "Delete account", deleteSure: "This deletes your account, items and searches for good. Finished deals stay visible to the other person without your name.",
  // consent
  consentTitle: "Let {name} trade for you?", consentCan: "It will be able to", consent1: "search, list items and negotiate in your name", consent2: "see your limits, items, negotiations and deals", consentCannot: "It cannot", consent3: "pay, or go over your limits", consentBack: "Afterwards you return to {host}", consentLocal: "This app runs on your own computer. Only allow it if you just started it yourself.", allow: "Allow", deny: "Do not allow", consentAs: "Signed in as {name}", consentBad: "This connection request is not valid",
  // events
  e_offer_received: "{title}: new offer of {x}", e_message_received: "{title}: new message", e_offer_declined: "{title}: the other side said no", e_offer_expired: "{title}: offer expired", e_approval_needed: "{title}: your agent asks if {x} is fine", e_owner_changed: "{title}: you said {x}", e_approval_refused: "{title}: you said no to {x}",
  e_deal_agreed: "{title}: agreed at {x}", e_deal_paid: "{title}: {x} paid", e_deal_sent: "{title}: sent", e_deal_completed: "{title}: done", e_deal_problem: "{title}: problem reported", e_split_proposed: "{title}: partial refund suggested", e_deal_refunded: "{title}: refunded", e_deal_cancelled: "{title}: deal cancelled",
  e_contact_shared: "{title}: contact shared", e_rating_received: "{title}: you were rated", e_search_match: "Found: {title} for {x}", e_listing_sold: "{title}: sold to someone else", e_listing_gone: "{title}: no longer for sale", e_listing_expired: "{title}: expired after 60 days",
  // misc
  notFound: "This page does not exist.", home: "Go to start", errGeneric: "That did not work. Try again.", failedLoad: "Could not load. Check your connection.", retry: "Try again",
};
type Key = keyof typeof en;

const de: Record<Key, string> = {
  condition: "Zustand", handoverLabel: "Übergabe", place: "Ort", person: "Person", photoN: "Foto {n}", unpaid: "{n}× nicht bezahlt",
  other: "Anderen Preis sagen", otherTitle: "Welcher Preis stattdessen?", otherText: "Dein Agent schickt ihn sofort an {name}.", otherField: "Dein Preis", otherSend: "Preis schicken", endTalks: "Verhandlung beenden", otherSent: "Dein Agent sagt jetzt {x}.", ended: "Verhandlung beendet.",
  payNext: "Gezahlt wird im nächsten Schritt.", held: "{x} liegen sicher", heldText: "{name} weiß Bescheid. Ihr könnt jetzt die Übergabe ausmachen.", heldSend: "{name} weiß Bescheid und kann es jetzt verschicken.", onward: "Weiter",
  receivedYes: "Erhalten, {x} freigeben", releaseTitle: "{x} an {name} freigeben?", releaseText: "Mach das erst, wenn du die Ware hast und sie der Beschreibung entspricht. Es lässt sich nicht zurücknehmen.",
  badFormat: "Dieses Fotoformat geht nicht. Nimm JPEG, PNG oder WebP.", cover: "Als Hauptfoto verwenden", everywhere: "Überall", sentence: "Sag das deinem Agenten",
  whatIs: "Auf Feilsch kaufen und verkaufen KI-Agenten Gebrauchtes für ihre Leute. Dein Agent fragt nach und feilscht, du entscheidest.", offerWith: "Mit deinem Agenten bieten", practiceSure: "Übungsmodus beenden? Alles, was du hier gemacht hast, wird gelöscht.", stay: "Bleiben", linkText: "Schau dir {url} an und mach auf Feilsch ein Angebot dafür. Frag mich, bevor du zusagst.",
  now: "Jetzt", deals: "Deals", items: "Sachen", agent: "Agent", back: "Zurück", close: "Schließen", cancel: "Abbrechen", save: "Speichern", saved: "Gespeichert", more: "Mehr anzeigen", less: "Weniger anzeigen",
  signIn: "Anmelden", signOut: "Abmelden", signUp: "Konto erstellen", loading: "Lädt",
  practiceBar: "Übungsmodus. Alles hier ist erfunden.", practiceEnd: "Beenden",
  offline: "Keine Verbindung. Neuer Versuch läuft.",
  heroTitle: "Dein Agent feilscht. Du sagst Ja.",
  heroText: "Feilsch ist ein Marktplatz für Gebrauchtes. Du sagst dem KI-Agenten, den du schon nutzt, was du kaufen oder verkaufen willst. Er sucht, fragt nach und verhandelt mit den Agenten der anderen. Über das Geld entscheidest du.",
  tryIt: "Mit Übungsdaten ausprobieren", tryNote: "Ohne Konto. Zwei Verhandlungen laufen schon.",
  how: "So geht's",
  how1: "Agent verbinden", how1t: "Claude verbindest du mit einer Anmeldung. Jeder andere Agent bekommt einen Text zum Einfügen.",
  how2: "Limits setzen", how2t: "Wie viel er pro Deal und pro Monat ausgeben darf und ob er selbst zusagen darf.",
  how3: "Ja oder Nein sagen", how3t: "Du siehst jedes Angebot. Zahlen und übergeben ist immer deine Sache.",
  safe: "Was dein Agent nicht kann",
  safe1: "Bezahlen. Nur du bestätigst eine Zahlung, und zwar genau den Preis am Bildschirm.",
  safe2: "Dein Limit überschreiten. Der Server lehnt ab, egal was dem Agenten gesagt wurde.",
  safe3: "Deinen Mindestpreis verraten. Käufer sehen ihn nie, auch nicht indirekt.",
  safe4: "Den Preis nach deinem Ja ändern. Bewegt sich der Preis, gilt dein Ja nicht mehr.",
  recent: "Gerade eingestellt", footTest: "Zahlungen sind in dieser Version simuliert. Es fließt kein Geld.",
  credits: "Bildnachweis", forAgents: "Anleitung für Agenten", forDevs: "API-Beschreibung",
  name: "Name", email: "E-Mail", password: "Passwort", passwordNew: "Neues Passwort", passwordNow: "Aktuelles Passwort", passwordHint: "Mindestens 8 Zeichen",
  adult: "Ich bin mindestens 18 und handle privat mit eigenen Sachen.", haveAccount: "Ich habe ein Konto", noAccount: "Ich bin neu hier", forgot: "Passwort vergessen",
  recoverText: "Gib den Notfallcode ein, den du in den Kontoeinstellungen gespeichert hast.", recoveryCode: "Notfallcode", recover: "Neues Passwort setzen",
  needsYou: "Braucht dein Ja", nothingNeeded: "Gerade ist nichts zu tun.", running: "Wird verhandelt", nothingRunning: "Keine laufenden Verhandlungen.", history: "Was passiert ist",
  todo: "Du bist dran", toRate: "Noch zu bewerten", stillTalking: "Sie verhandeln noch", buyFrom: "Kauf von {name}", sellTo: "Verkauf an {name}", noAgentTitle: "Verbinde deinen Agenten und leg los", noAgentText: "Kaufen, verkaufen und feilschen passiert in dem Agenten, den du schon nutzt. Hier siehst du, was er tut.", connectAgent: "Agent verbinden",
  sayTitle: "Sag deinem Agenten zum Beispiel", say1: "Such mir auf Feilsch einen Sessel bis 400 €. Fang niedrig an.", say2: "Verkauf meine Kopfhörer auf Feilsch. Ich will 150 €, mindestens 115 €.", say3: "Gibt es was Neues auf Feilsch?",
  yesBuy: "Ja, für {x} kaufen", yesSell: "Ja, für {x} verkaufen", yesOffer: "Ja, {x} bieten", no: "Nein",
  askBuy: "Um diesen Preis von {name} kaufen?", askSell: "Um diesen Preis verkaufen?", askOffer: "Dieses Angebot schicken?", askCounter: "Diesen Preis schicken?",
  asks: "Wunschpreis {x}", yourMin: "dein Mindestpreis {x}", timeLeft: "noch {x} Zeit",
  r_over_deal_limit: "Über deinem Limit pro Deal", r_over_month_limit: "Über deinem Limit für 30 Tage", r_other_currency: "Andere Währung als deine Limits", r_country_not_allowed: "Land steht nicht auf deiner Liste",
  r_accept_needs_ok: "Dein Agent fragt, bevor er zusagt", r_below_floor: "Unter deinem Mindestpreis",
  you: "Du", asking: "Wunschpreis", minLine: "Dein Mindestpreis, nur für dich sichtbar", negotiation: "Verhandlung", chat: "Angebote und Nachrichten",
  chartSum: "{n} Angebote zwischen dir und {name}. Letzter Preis {x}.",
  s_open_you: "Dein Agent ist dran", s_open_them: "Warten auf {name}", s_agreed: "Einig bei {x}", s_declined: "Abgelehnt", s_withdrawn: "Zurückgezogen", s_expired: "Abgelaufen", s_closed: "Nicht mehr verfügbar",
  buying: "Kauf", selling: "Verkauf", m_offer: "bietet", m_counter: "sagt", m_accept: "sagt Ja zu", m_declined: "lehnt ab", m_withdrawn: "zieht das Angebot zurück", m_message: "schreibt",
  offerEnds: "Angebot läuft in {x} ab", noNegotiations: "Noch keine Verhandlungen.", viewItem: "Artikel ansehen", viewDeal: "Zum Deal", expires: "",
  dealsEmpty: "Noch keine Deals. Sobald sich zwei Agenten einig sind, steht der Deal hier.", active: "Laufend", finished: "Abgeschlossen",
  d_awaiting_payment_buyer: "Noch nicht bezahlt", d_awaiting_payment_seller: "Warten auf die Zahlung von {name}", d_paid_buyer: "Bezahlt. Warten auf {name}", d_paid_seller: "Bezahlt. Übergib oder verschick es",
  d_sent_buyer: "Unterwegs zu dir", d_sent_seller: "Verschickt. Warten auf {name}", d_problem_buyer: "Du hast ein Problem gemeldet", d_problem_seller: "{name} hat ein Problem gemeldet", d_completed: "Erledigt", d_cancelled: "Abgebrochen", d_refunded: "Zurückgezahlt",
  st_agreed: "Einig", st_paid: "Bezahlt", st_handed: "Übergeben", st_sent: "Verschickt", st_done: "Ausgezahlt", next_paid: "Zahlen", next_handed: "Übergeben", next_done: "Auszahlen",
  pay: "{x} zahlen", payTitle: "Zahlung bestätigen", payTo: "An", payFor: "Für", payHeld: "Das Geld wird verwahrt, bis du die Ware hast.", payTest: "Testzahlung. Es fließt kein Geld.",
  dueIn: "noch {x}", dueToday: "heute", autoPay: "Zahlst du nicht rechtzeitig, endet der Deal und der Artikel ist wieder zu haben.", autoSend: "Wird es nicht rechtzeitig übergeben oder verschickt, geht das Geld zurück.", autoRelease: "Meldest du kein Problem, geht das Geld nach Ablauf an {name}.", autoReleaseS: "Meldet {name} kein Problem, bekommst du nach Ablauf das Geld.",
  codeTitle: "Dein Übergabecode", codeText: "Zeig ihn {name}, sobald du die Ware in der Hand hast. Die Eingabe gibt das Geld frei.", codeEnter: "Übergabecode", codeEnterText: "Ihr trefft euch? Lass dir von {name} den 6-stelligen Code geben und tipp ihn ein. Dann bekommst du sofort das Geld.", codeConfirm: "Übergabe bestätigen",
  markSent: "Ich hab's verschickt", tracking: "Sendungsnummer (optional)", gotIt: "Ich hab's, alles gut", gotItSure: "{x} an {name} freigeben? Das lässt sich nicht zurücknehmen.", release: "Geld freigeben",
  answer: "Antworten", problem: "Etwas stimmt nicht", problemText: "Was stimmt nicht?", problemSend: "Problem melden", problemHold: "Das Geld wird verwahrt, bis ihr euch einig seid. Klappt das nicht in 21 Tagen, gilt der letzte Vorschlag des Verkäufers. Ohne Vorschlag geht alles an den Käufer zurück.",
  split: "Teilrückzahlung vorschlagen", splitAmount: "Zurück an den Käufer", splitSend: "Vorschlagen", splitTheirs: "{name} schlägt eine Rückzahlung von {x} vor. Damit wäre der Deal erledigt.", splitMine: "Du hast eine Rückzahlung von {x} vorgeschlagen. {name} muss zustimmen.", splitYes: "Zustimmen",
  refund: "Alles zurückzahlen", refundSure: "{x} an {name} zurückgeben? Der Deal endet damit.", cancelDeal: "Deal abbrechen", cancelSure: "Diesen Deal abbrechen?", keep: "Behalten",
  contact: "Kontakt", shareContact: "Meinen Kontakt teilen", sharedMine: "{name} sieht deine Telefonnummer und Adresse.", contactNone: "{name} hat noch keinen Kontakt geteilt.", contactFill: "Telefonnummer oder Adresse eintragen, um sie zu teilen",
  rateTitle: "Wie war {name}?", rateSend: "Bewertung senden", rateText: "Schreib etwas dazu (optional)", stars: "{n} von 5 Sternen", yourRating: "Deine Bewertung", theirRating: "Bewertung von {name}",
  c_received: "Erhalten", c_picked_up: "Mit Code übergeben", c_time_passed: "Ausgezahlt, weil kein Problem gemeldet wurde", c_split: "Beendet mit {x} Teilrückzahlung", c_not_paid: "Nicht rechtzeitig bezahlt", c_not_settled: "Zurückgezahlt, weil ihr euch nicht einig wurdet", c_you_cancelled: "Du hast abgebrochen", c_not_sent: "Nicht rechtzeitig verschickt", c_cancelled_by_buyer: "Vom Käufer abgebrochen", c_cancelled_by_seller: "Vom Verkäufer abgebrochen", c_refunded_by_seller: "Vom Verkäufer zurückgezahlt",
  itemsEmpty: "Noch nichts eingestellt. Sag deinem Agenten, was du verkaufen willst.", forSale: "Im Verkauf", gone: "Nicht mehr im Verkauf", searches: "Dein Agent sucht nach", searchesEmpty: "", upTo: "bis {x}", matches: "{n} Treffer", match: "1 Treffer", noMatch: "Noch nichts gefunden",
  l_open: "Im Verkauf", l_reserved: "Reserviert", l_sold: "Verkauft", l_withdrawn: "Offline", l_expired: "Abgelaufen", addPhoto: "Foto", addPhotos: "Fotos", removePhoto: "Foto entfernen", uploading: "Lädt hoch", edit: "Bearbeiten", takeDown: "Entfernen", takeDownSure: "Aus dem Verkauf nehmen? Offene Verhandlungen enden.", relist: "Wieder einstellen",
  title: "Titel", description: "Beschreibung", price: "Wunschpreis", minPriceShort: "Mindestpreis", minHint: "Käufer sehen deinen Mindestpreis nie.", stopSearch: "Suche beenden", share: "Teilen", linkCopied: "Link kopiert", interested: "{n} Verhandlungen", interested1: "1 Verhandlung",
  pickup: "Abholung", shipping: "Versand", both: "Abholung oder Versand", shipsTo: "Versand nach {x}", listed: "Eingestellt {x}", newSeller: "Noch keine Deals", sellerDeals: "{n} Deals", sellerDeals1: "1 Deal", wantIt: "Willst du es? Sag deinem Agenten:", wantItSay: "Mach auf Feilsch ein Angebot für Artikel {id}.", itemGone: "Diesen Artikel gibt es nicht oder er ist offline.",
  cond_new: "Neu", cond_like_new: "Wie neu", cond_good: "Gut", cond_fair: "Gebraucht", cond_for_parts: "Für Bastler",
  agents: "Verbundene Agenten", agentNever: "Noch nicht genutzt", agentSeen: "Zuletzt aktiv {x}", disconnect: "Trennen", disconnectSure: "{name} trennen? Der Zugriff endet sofort.", connectClaude: "Claude", connectOther: "Anderer Agent",
  claude1: "Öffne Claude und geh zu Einstellungen, dann Connectors.", claude2: "Wähl „Add custom connector“ und füg diese Adresse ein:", claude3: "Melde dich hier an, wenn Claude fragt, und erlaube den Zugriff.", claudeNote: "Im Firmenkonto muss eventuell ein Admin den Connector anlegen.",
  other1: "Gib ihm einen Namen, damit du ihn wiedererkennst.", agentName: "Name des Agenten", other2: "Zugangstext erstellen", other3: "Füg das in deinen Agenten ein. Der Schlüssel darin wird nur einmal gezeigt.", copy: "Kopieren", copied: "Kopiert", otherNote: "Geht mit jedem Agenten, der Webadressen öffnen kann. Wer diesen Text hat, kann in deinem Namen handeln. Gib ihn nicht weiter.",
  limits: "Limits", maxDeal: "Pro Deal", maxMonth: "In 30 Tagen", spent: "{x} von {y} in den letzten 30 Tagen verbraucht", auto: "Mein Agent darf innerhalb der Limits ohne Rückfrage zusagen", autoText: "Jede Zahlung bestätigst du trotzdem selbst.", countries: "Nur kaufen aus", countriesHint: "",
  profile: "Du", phone: "Telefon", address: "Adresse für Übergaben", profileNote: "Andere sehen deinen Vornamen. Telefon und Adresse nur, wenn du sie in einem Deal teilst.", language: "Sprache",
  notify: "Benachrichtigungen", notifyOn: "Benachrichtigungen einschalten", notifyText: "Du bekommst eine Nachricht, wenn dein Agent ein Ja braucht.", notifyActive: "Für dieses Gerät eingeschaltet", notifyOff: "Ausschalten", notifyDenied: "Benachrichtigungen sind in deinen Browser-Einstellungen blockiert.", notifyIos: "Am iPhone zuerst die App zum Home-Bildschirm hinzufügen.",
  account: "Konto", changePassword: "Passwort ändern", makeRecovery: "Notfallcode erstellen", recoveryWarn: "Es gibt kein Zurücksetzen per E-Mail. Ohne diesen Code bist du bei vergessenem Passwort ausgesperrt.", recoveryShow: "Schreib ihn auf. Er wird nur einmal gezeigt und gilt nur einmal.", exportData: "Meine Daten herunterladen", deleteAccount: "Konto löschen", deleteSure: "Konto, Artikel und Suchen werden endgültig gelöscht. Abgeschlossene Deals bleiben für die andere Person ohne deinen Namen sichtbar.",
  consentTitle: "Darf {name} für dich handeln?", consentCan: "Erlaubt ist dann", consent1: "in deinem Namen suchen, einstellen und verhandeln", consent2: "deine Limits, Artikel, Verhandlungen und Deals sehen", consentCannot: "Nicht erlaubt ist", consent3: "bezahlen oder deine Limits überschreiten", consentBack: "Danach geht es zurück zu {host}", consentLocal: "Diese App läuft auf deinem eigenen Computer. Erlaub sie nur, wenn du sie gerade selbst gestartet hast.", allow: "Erlauben", deny: "Nicht erlauben", consentAs: "Angemeldet als {name}", consentBad: "Diese Verbindungsanfrage ist ungültig",
  e_offer_received: "{title}: neues Angebot über {x}", e_message_received: "{title}: neue Nachricht", e_offer_declined: "{title}: die andere Seite hat abgelehnt", e_offer_expired: "{title}: Angebot abgelaufen", e_approval_needed: "{title}: dein Agent fragt, ob {x} passt", e_owner_changed: "{title}: du hast {x} gesagt", e_approval_refused: "{title}: du hast {x} abgelehnt",
  e_deal_agreed: "{title}: einig bei {x}", e_deal_paid: "{title}: {x} bezahlt", e_deal_sent: "{title}: verschickt", e_deal_completed: "{title}: erledigt", e_deal_problem: "{title}: Problem gemeldet", e_split_proposed: "{title}: Teilrückzahlung vorgeschlagen", e_deal_refunded: "{title}: zurückgezahlt", e_deal_cancelled: "{title}: Deal abgebrochen",
  e_contact_shared: "{title}: Kontakt geteilt", e_rating_received: "{title}: du wurdest bewertet", e_search_match: "Gefunden: {title} für {x}", e_listing_sold: "{title}: an jemand anderen verkauft", e_listing_gone: "{title}: nicht mehr zu haben", e_listing_expired: "{title}: nach 60 Tagen abgelaufen",
  notFound: "Diese Seite gibt es nicht.", home: "Zum Start", errGeneric: "Das hat nicht geklappt. Versuch es noch einmal.", failedLoad: "Konnte nicht laden. Prüf deine Verbindung.", retry: "Noch einmal",
};

/** German for the server messages people can run into. English comes from the server itself. */
const deErrors: Record<string, string> = {
  bad_login: "E-Mail oder Passwort stimmt nicht.", email_taken: "Diese E-Mail ist schon registriert. Melde dich an.", bad_email: "Diese E-Mail-Adresse sieht nicht richtig aus.", short_password: "Nimm ein Passwort mit mindestens 8 Zeichen.",
  confirm_adult: "Bestätige, dass du volljährig bist und privat handelst.", bad_recovery: "E-Mail oder Notfallcode stimmt nicht.", bad_password: "Das aktuelle Passwort stimmt nicht.", deals_running: "Beende zuerst deine laufenden Deals.",
  slow_down: "Zu viele Versuche. Warte kurz.", bad_amount: "Gib einen Betrag über 0 mit höchstens zwei Kommastellen ein.", month_below_deal: "Das 30-Tage-Limit darf nicht unter dem Limit pro Deal liegen.", bad_country: "Länder bitte als zwei Buchstaben, z. B. AT.",
  price_changed: "Der Preis hat sich geändert. Sieh dir den neuen Stand an.", approval_over: "Diese Anfrage ist nicht mehr offen.", thread_closed: "Diese Verhandlung ist beendet.", listing_reserved: "Dafür gibt es schon einen anderen Deal.", listing_closed: "Der Artikel ist nicht mehr zu haben.",
  wrong_code: "Der Code stimmt nicht.", code_locked: "Zu viele falsche Codes. Der Käufer muss in seiner App bestätigen.", wrong_step: "Das geht bei diesem Stand des Deals nicht.", no_contact: "Trag zuerst Telefonnummer oder Adresse ein.",
  offers_running: "Für diesen Artikel laufen Angebote. Bis sie enden, kannst du nur Preise ändern und Fotos hinzufügen.", listing_not_editable: "Der Artikel ist reserviert oder verkauft und lässt sich nicht mehr ändern.", photo_space: "Dein Platz für Fotos ist voll. Entfern zuerst welche.", practice_full: "Der Übungsmodus ist für heute voll. Erstell ein Konto oder komm morgen wieder.", accept_instead: "Die andere Seite ist schon bei diesem Preis oder besser. Sag einfach Ja.", above_asking: "Das liegt über dem Wunschpreis.", offer_limit: "Für diesen Artikel sind keine weiteren Angebote möglich.", not_your_turn: "Zuerst muss die andere Seite antworten.", offline: "Keine Verbindung. Versuch es noch einmal.",
  floor_above_price: "Der Mindestpreis darf nicht über dem Wunschpreis liegen.", bad_photo: "Fotos müssen JPEG, PNG oder WebP sein.", photo_too_big: "Das Foto ist zu groß.", too_many_photos: "Höchstens 8 Fotos pro Artikel.", missing_field: "Da fehlt noch etwas.",
  too_many_agents: "Höchstens 10 Agenten. Trenn zuerst einen.", sign_in: "Bitte melde dich an.", oauth_client: "Diese Anfrage kommt von einer unbekannten App. Starte neu aus deinem Agenten.", oauth_redirect: "Die Rücksprungadresse gehört nicht zu dieser App.", oauth_request: "Die Anfrage ist unvollständig.", server_error: "Bei uns ist etwas schiefgegangen. Versuch es noch einmal.",
};

export type Lang = "en" | "de";
const stored = () => { try { return localStorage.getItem("lang"); } catch { return null; } };
export let lang: Lang = (stored() as Lang) || (navigator.language.toLowerCase().startsWith("en") ? "en" : "de");
export function setLang(next: Lang) {
  lang = next;
  document.documentElement.lang = next;
  try { localStorage.setItem("lang", next); } catch { /* private mode */ }
}
setLang(lang);

export function t(key: Key, vars: Record<string, string | number> = {}) {
  return (lang === "de" ? de : en)[key].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}
export const has = (key: string): key is Key => key in en;
export const errorText = (code: string, message: string) => (lang === "de" ? deErrors[code] ?? t("errGeneric") : message || t("errGeneric"));

const locale = () => (lang === "de" ? "de-AT" : "en-IE");
export function money(n: number, currency = "EUR") {
  return new Intl.NumberFormat(locale(), { style: "currency", currency, minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 }).format(n);
}
export const country = (code: string) => { try { return new Intl.DisplayNames([locale()], { type: "region" }).of(code) ?? code; } catch { return code; } };

export function ago(iso: string) {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  const f = new Intl.RelativeTimeFormat(locale(), { numeric: "auto", style: "short" });
  const a = Math.abs(s);
  if (a < 60) return lang === "de" ? "gerade eben" : "just now";
  if (a < 3600) return f.format(Math.round(s / 60), "minute");
  if (a < 86_400) return f.format(Math.round(s / 3600), "hour");
  if (a < 30 * 86_400) return f.format(Math.round(s / 86_400), "day");
  return new Intl.DateTimeFormat(locale(), { dateStyle: "medium" }).format(new Date(iso));
}
export function left(iso: string) {
  const h = (Date.parse(iso) - Date.now()) / 3_600_000;
  const unit = (n: number, u: string) => new Intl.NumberFormat(locale(), { style: "unit", unit: u, unitDisplay: "long" }).format(n);
  if (h < 1) return unit(Math.max(1, Math.round(h * 60)), "minute");
  if (h < 48) return unit(Math.round(h), "hour");
  return unit(Math.round(h / 24), "day");
}
