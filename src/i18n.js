// Texts shown by the code (action messages, widget rows) in the four languages
// of the manifest. The SDK and the core pick the user's language.

export const TEXTS = {
  connected: {
    en: 'Connected to Nice G.O.',
    fr: 'Connecté à Nice G.O.',
    de: 'Mit Nice G.O. verbunden',
    es: 'Conectado a Nice G.O.',
  },
  noCredentials: {
    en: 'Enter your Nice G.O. e-mail and password first.',
    fr: "Renseignez d'abord l'e-mail et le mot de passe Nice G.O.",
    de: 'Gib zuerst E-Mail und Passwort von Nice G.O. ein.',
    es: 'Introduce primero el correo y la contraseña de Nice G.O.',
  },
  authFailed: {
    en: 'Nice G.O. refused the e-mail or the password.',
    fr: "Nice G.O. a refusé l'e-mail ou le mot de passe.",
    de: 'Nice G.O. hat E-Mail oder Passwort abgelehnt.',
    es: 'Nice G.O. ha rechazado el correo o la contraseña.',
  },
  cloudError: {
    en: 'The Nice G.O. cloud is unreachable, try again later.',
    fr: 'Le cloud Nice G.O. est injoignable, réessayez plus tard.',
    de: 'Die Nice G.O.-Cloud ist nicht erreichbar, versuche es später erneut.',
    es: 'La nube de Nice G.O. no responde, inténtalo más tarde.',
  },
  initFailed: {
    en: 'Initialization failed, check the integration logs.',
    fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
    de: 'Initialisierung fehlgeschlagen, prüfe die Logs der Integration.',
    es: 'La inicialización ha fallado, revisa los registros de la integración.',
  },
  doorsFound: (count) => ({
    en: `${count} garage door(s) found.`,
    fr: `${count} porte(s) de garage trouvée(s).`,
    de: `${count} Garagentor(e) gefunden.`,
    es: `${count} puerta(s) de garaje encontrada(s).`,
  }),
  opening: {
    en: 'Opening command sent.',
    fr: "Commande d'ouverture envoyée.",
    de: 'Öffnungsbefehl gesendet.',
    es: 'Orden de apertura enviada.',
  },
  closing: {
    en: 'Closing command sent.',
    fr: 'Commande de fermeture envoyée.',
    de: 'Schließbefehl gesendet.',
    es: 'Orden de cierre enviada.',
  },
  lightOn: {
    en: 'Light turned on.',
    fr: 'Éclairage allumé.',
    de: 'Licht eingeschaltet.',
    es: 'Luz encendida.',
  },
  lightOff: {
    en: 'Light turned off.',
    fr: 'Éclairage éteint.',
    de: 'Licht ausgeschaltet.',
    es: 'Luz apagada.',
  },
  noLight: {
    en: 'This door has no light.',
    fr: "Cette porte n'a pas d'éclairage.",
    de: 'Dieses Tor hat kein Licht.',
    es: 'Esta puerta no tiene luz.',
  },
  unknownDoor: {
    en: 'Unknown garage door.',
    fr: 'Porte de garage inconnue.',
    de: 'Unbekanntes Garagentor.',
    es: 'Puerta de garaje desconocida.',
  },
};

export const STATUS_TEXTS = {
  open: { en: 'Open', fr: 'Ouverte', de: 'Offen', es: 'Abierta' },
  closed: { en: 'Closed', fr: 'Fermée', de: 'Geschlossen', es: 'Cerrada' },
  opening: { en: 'Opening', fr: 'Ouverture', de: 'Öffnet', es: 'Abriendo' },
  closing: { en: 'Closing', fr: 'Fermeture', de: 'Schließt', es: 'Cerrando' },
};
