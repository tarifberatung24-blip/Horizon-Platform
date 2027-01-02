import type { Locale } from "@/lib/i18n/dictionaries"

/** Short copy of the voice strip and the function cards on the home page (design C, 2026-12-25). */
export type HomeVoiceCopy = {
  stripTitle: string
  stripLine: string
  listen: string
  pause: string
  open: string
  failed: string
  functionsTitle: string
  /** One short line per voice script id; a script without a line is not shown as a card. */
  lines: Record<string, string>
}

export const homeVoiceCopy: Record<Locale, HomeVoiceCopy> = {
  bg: {
    stripTitle: "Чуй какво мога",
    stripLine: "Здравей, аз съм Horizon. Натисни и слушай.",
    listen: "Слушай",
    pause: "Спри",
    open: "Отвори",
    failed: "Звукът не може да се пусне на това устройство.",
    functionsTitle: "Какво можеш днес",
    lines: {
      guide: "Снимай писмото. Получаваш обяснение и отговор.",
      jobs: "Намери работа в Германия.",
      benefits: "Виж какво ти се полага.",
      kindergeld: "Заявление за Kindergeld от снимка.",
      steuer: "Започни със снимка на документите.",
      "welcome-desk": "За работодатели, които наемат хора.",
    },
  },
  de: {
    stripTitle: "Hör, was ich kann",
    stripLine: "Hallo, ich bin Horizon. Drücken und zuhören.",
    listen: "Anhören",
    pause: "Stopp",
    open: "Öffnen",
    failed: "Der Ton kann auf diesem Gerät nicht abgespielt werden.",
    functionsTitle: "Was du heute kannst",
    lines: {
      guide: "Brief fotografieren. Erklärung und Antwort bekommen.",
      jobs: "Arbeit in Deutschland finden.",
      benefits: "Sieh, was dir zusteht.",
      kindergeld: "Kindergeld-Antrag aus einem Foto.",
      steuer: "Starte mit einem Foto deiner Unterlagen.",
      "welcome-desk": "Für Arbeitgeber, die Menschen einstellen.",
    },
  },
}
