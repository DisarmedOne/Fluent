# Course files

One plain-text file per language (`es.course`, `fr.course`, `de.course`). Lines starting with `#` are comments.

```
course es | Spanish | Español | es-ES      id | English name | own name | voice language
about: One or two sentences for the course card.
hello: ¡Hola!

=== placement
? Question
* the right option
- a wrong option
unit: unit-id the question proves
why: Shown after answering.

=== unit unit-id | Title | One-line summary
--- lesson lesson-id | Title | minutes
note:
Grammar explanation. **bold**, `code`, "- " lists, blank lines between paragraphs.
words:
el café = coffee | the coffee         nouns with their article; English alternatives after |
sentences:
Soy Ana. | Yo soy Ana. = I am Ana. | I'm Ana.     first form is shown; (word) marks an optional word
gaps:
Yo [hablo] español. = I speak Spanish. ~ hablas, habla     [answer|other answer] ~ two or more wrong options
```

Exercises are made from these by `index.js`: new words are introduced, matched, chosen and typed; sentences are built
from word tiles, translated both ways and heard; gaps are chosen or typed. `courses.test.js` checks that every
exercise can be answered with its own solution.
