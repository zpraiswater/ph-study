export interface Card {
  id: string
  term: string
  definition: string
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
