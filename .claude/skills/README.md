# Projekt-Skills

Unverändert übernommene Skills für Claude Code (Stand 10.12.2026). Vor einem Update den neuen
Inhalt lesen, nicht blind überschreiben. Recherche: `docs/RESEARCH_REPOS_SKILLS.md`.

| Skill | Quelle | Lizenz | Zweck |
|---|---|---|---|
| `play-policy-insights` | [android/skills](https://github.com/android/skills) `play/` @ `3b5552a` | Apache-2.0 | Google-Play-Richtlinien: Data safety, Demo-Login, Berechtigungen |
| `app-store-review` | [safaiyeh/app-store-review-skill](https://github.com/safaiyeh/app-store-review-skill) v1.5.0 @ `7197cff` (11.12.2026) | MIT | Apple-Prüfrichtlinien (Stand 16.10.2026) vor dem Einreichen der iPhone-App (`ios/`); Feedback an den Autor nur nach Zustimmung |
| `expo-overview`, `expo-router`, `expo-upgrade`, `expo-data-fetching`, `eas-app-stores` | [expo/skills](https://github.com/expo/skills) `plugins/expo/skills/` @ `612db15` | MIT | Android-App (`mobile/`) |

`play-policy-insights` braucht ein Android-Projekt: vorher in einer Kopie von `mobile/`
`npx expo prebuild --platform android --no-install` ausführen und den Skill auf diese Kopie
richten. Er schreibt nur nach `.scratch/` (in `.gitignore`).
