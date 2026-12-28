export interface CardImage {
  /** The picture itself, as a data: address. */
  data: string
  /** Read aloud by screen readers. May be blank. */
  description: string
}

/** Each side has text, an image or both. */
export interface Card {
  id: string
  term: string
  definition: string
  termImage?: CardImage
  definitionImage?: CardImage
}

export interface StudySet {
  id: string
  title: string
  subject: string
  description: string
  cards: Card[]
  /** Milliseconds since 1970, as given by Date.now(). */
  createdAt: number
  updatedAt: number
}

/** The parts of a set a person types in. */
export type SetContent = Pick<StudySet, 'title' | 'subject' | 'description' | 'cards'>

/** What a list of sets shows. Cards and images are left out so the list opens quickly. */
export type SetSummary = Omit<StudySet, 'cards'> & { count: number }
