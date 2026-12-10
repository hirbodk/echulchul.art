---
title: Opening Ritual
project: night-garden
artists: [hiri, setayesh]
year: 2025
thumbnail: ./thumb.jpg
template: performance
excerpt: SAMPLE. First act of Night Garden, performed at dusk.
order: 1
blocks:
  # Full-screen slides, Katya-style: each one fills the screen, scrolling settles on the next.
  - type: slides
    items:
      - layout: text            # text panel + photo
        side: left
        title: true
        image: ./05.jpg
        alt: "SAMPLE: performer in the half dark"
        text: |
          Live performance · 40 minutes

          SAMPLE TEXT. Performers enter one by one as the light leaves the room.
          The sound is built live from contact microphones placed on the floor.

          **Performance** Setayesh<br>
          **Sound** Hiri<br>
          **Place** SAMPLE, Berlin<br>
          **Date** 21 June 2025
      - layout: split           # two photos side by side
        images:
          - { image: ./02.jpg, alt: "SAMPLE: branches against red light" }
          - { image: ./06.jpg, alt: "SAMPLE: figure" }
      - layout: full            # one photo, text on top
        image: ./07.jpg
        alt: "SAMPLE: the room at dusk"
        dim: 0.2
        textPosition: bottom-left
        text: |
          *“The room goes dark one candle at a time.”*
      - layout: split
        images:
          - { image: ./08.jpg, alt: "SAMPLE: portrait" }
          - { image: ./03.jpg, alt: "SAMPLE: detail", focus: "30% 50%" }
      - layout: full
        image: ./01.jpg
        alt: "SAMPLE: wide shot"
        fit: contain           # whole photo, black around it
  - type: video
    title: Documentation (sample Vimeo embed)
    url: https://vimeo.com/76979871
  - type: audio
    title: Soundtrack (sample SoundCloud embed)
    url: https://soundcloud.com/forss/flickermood
---
