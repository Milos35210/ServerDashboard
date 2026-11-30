"""Platzhalter für die spätere KI-Steuerung (Gemini API oder lokal über Ollama).

Idee: Jedes Widget beschreibt seine Aktionen (siehe core/widget.py). Diese
Beschreibungen werden der KI als "Tools" gegeben. Die KI entscheidet dann
z. B. bei "Trag mir morgen 10 Uhr Zahnarzt ein", dass sie
calendar/create_event mit passenden Parametern aufruft.

Noch nicht aktiv. Was schon da ist:
- tools.py:    baut die Tool-Liste aus allen Widget-Aktionen
- provider.py: Schnittstelle, die ein Gemini- oder Ollama-Anbieter erfüllen muss
"""
