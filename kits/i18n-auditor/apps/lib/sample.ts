/**
 * Demo data: an English → Polish catalog for a note-taking app with one deliberate bug per check.
 * Polish is used on purpose — it needs four plural forms (one, few, many, other), which is
 * exactly where real translations break.
 */

export const SAMPLE_SOURCE = `{
  "app": {
    "title": "Acme Notes",
    "greeting": "Welcome back, {name}!"
  },
  "nav": {
    "upgradeNow": "Upgrade now"
  },
  "inbox": {
    "unread": "{count, plural, one {You have # unread message} other {You have # unread messages}}",
    "empty": "Your inbox is empty.",
    "deleteConfirm": "Delete <b>{title}</b> permanently?"
  },
  "billing": {
    "trialEnds": "Your trial ends in %d days.",
    "renewal": "Your plan renews on %s for %d credits."
  },
  "settings": {
    "save": "Save changes",
    "signOut": "Sign out",
    "notifications": "Email notifications",
    "exportHint": "Export your notes as a ZIP file at any time.",
    "invite": "Invite people to your workspace.",
    "leavePrompt": "Are you sure you want to leave this workspace?",
    "deleteAccount": "Delete account"
  },
  "form": {
    "nameLabel": "Name: "
  },
  "onboarding": {
    "step1": "Create your first note"
  },
  "errors": {
    "network": "Could not reach the server. Check your connection and try again."
  }
}
`;

export const SAMPLE_TARGET = `{
  "app": {
    "title": "Acme Notes",
    "greeting": "Witaj ponownie, {imie}!"
  },
  "nav": {
    "upgradeNow": "Przejdź teraz na wyższy plan subskrypcji"
  },
  "inbox": {
    "unread": "{count, plural, one {Masz # nieprzeczytaną wiadomość} other {Masz # nieprzeczytanych wiadomości}}",
    "empty": "Twoja skrzynka odbiorcza jest pusta.",
    "deleteConfirm": "Usunąć <b>{title} na zawsze?"
  },
  "billing": {
    "trialEnds": "Twój okres próbny kończy się za %d dni.",
    "renewal": "Za %d kredytów Twój plan zostanie odnowiony %s."
  },
  "settings": {
    "save": "Zapisz zmiany",
    "signOut": "Zarejestruj się",
    "notifications": "Email notifications",
    "exportHint": "Eksportuj notatki jako plik ZIP.",
    "invite": "Zaproś osoby do swojego obszaru roboczego.",
    "leavePrompt": "Czy na pewno chce Pan opuścić tę przestrzeń roboczą?",
    "oldBeta": "Funkcje beta"
  },
  "form": {
    "nameLabel": "Imię:"
  },
  "onboarding": {
    "step1": ""
  },
  "errors": {
    "network": "Nie można połączyć się z serwerem. Sprawdź połączenie i spróbuj ponownie."
  }
}
`;

export const SAMPLE_GLOSSARY = `# term => approved translation; a bare term means "do not translate"
Acme Notes
workspace => przestrzeń robocza
note => notatka`;

export const SAMPLE_CONTEXT =
  "Note-taking web app for small teams. Informal tone: address the user as \"ty\", never \"Pan/Pani\". Button labels must stay short.";
