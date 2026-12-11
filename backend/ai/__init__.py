"""KI-Assistent (JARVIS) für das Dashboard.

Jedes Widget beschreibt seine Aktionen (siehe core/widget.py). Diese
Beschreibungen bekommt die KI als Werkzeuge. Sagt man „Trag mir morgen 10 Uhr
Zahnarzt ein“, ruft sie calendar/create_event mit passenden Parametern auf.

- assistant.py: Einstellungen (.env), Systemanweisung, führt Werkzeuge aus
- gemini.py:    Gemini über die REST-API, inklusive Sprachaufnahmen
- tools.py:     baut die Werkzeug-Liste aus allen Widget-Aktionen
- provider.py:  Schnittstelle, die ein Anbieter erfüllen muss (später z. B. Ollama)
"""
