import type { StudySet } from './types'

type Pair = [term: string, definition: string]

const algebra: Pair[] = [
  ['variable', 'A letter or symbol that stands for a number'],
  ['constant', 'A value that does not change'],
  ['coefficient', 'The number multiplied by a variable, such as 5 in 5x'],
  ['term', 'A number, a variable, or a product of numbers and variables'],
  ['like terms', 'Terms with the same variables raised to the same powers'],
  ['expression', 'Numbers, variables and operations with no equal sign'],
  ['equation', 'A statement that two expressions are equal'],
  ['inequality', 'A statement that compares two expressions using <, >, ≤ or ≥'],
  ['exponent', 'A number that tells how many times the base is used as a factor'],
  ['slope', 'The steepness of a line: its rise divided by its run'],
  ['y-intercept', 'The y-value where a graph crosses the y-axis'],
  ['slope-intercept form', 'y = mx + b'],
  ['function', 'A relation in which each input has exactly one output'],
  ['domain', 'All the possible inputs of a function'],
  ['range', 'All the possible outputs of a function'],
]

const cells: Pair[] = [
  ['cell membrane', 'Thin outer layer that controls what enters and leaves the cell'],
  ['cell wall', 'Stiff layer outside the membrane that supports plant cells'],
  ['nucleus', "Holds the cell's DNA and directs its activities"],
  ['cytoplasm', 'The material inside the cell membrane that surrounds the organelles'],
  ['mitochondrion', 'Releases energy from food through cellular respiration'],
  ['chloroplast', 'Captures sunlight to make sugar in plant cells'],
  ['ribosome', 'Builds proteins'],
  ['rough endoplasmic reticulum', 'Membrane network with ribosomes that helps make and move proteins'],
  ['smooth endoplasmic reticulum', 'Membrane network without ribosomes that makes lipids'],
  ['Golgi apparatus', 'Modifies, sorts and packages proteins for transport'],
  ['lysosome', 'Contains enzymes that break down waste and worn-out cell parts'],
  ['vacuole', 'Stores water, food or waste, and is large in plant cells'],
  ['prokaryote', 'An organism whose cell has no nucleus, such as a bacterium'],
  ['eukaryote', 'An organism whose cells have a nucleus'],
]

const food: Pair[] = [
  ['la manzana', 'apple'],
  ['el plátano', 'banana'],
  ['la naranja', 'orange'],
  ['las uvas', 'grapes'],
  ['el pan', 'bread'],
  ['el queso', 'cheese'],
  ['la leche', 'milk'],
  ['el agua', 'water'],
  ['el jugo', 'juice'],
  ['el huevo', 'egg'],
  ['el pollo', 'chicken'],
  ['el pescado', 'fish'],
  ['el arroz', 'rice'],
  ['la ensalada', 'salad'],
  ['la sopa', 'soup'],
  ['las verduras', 'vegetables'],
]

function sample(now: number, id: string, title: string, subject: string, description: string, pairs: Pair[]): StudySet {
  return {
    id,
    title,
    subject,
    description,
    cards: pairs.map(([term, definition], i) => ({ id: `${id}-${i + 1}`, term, definition })),
    createdAt: now,
    updatedAt: now,
  }
}

export function sampleSets(): StudySet[] {
  const now = Date.now()
  return [
    sample(
      now,
      'sample-algebra',
      'Algebra 1 vocabulary',
      'Math',
      'Words used for expressions, equations and functions.',
      algebra,
    ),
    sample(now, 'sample-cells', 'Cell biology', 'Science', 'Parts of plant and animal cells and what they do.', cells),
    sample(
      now,
      'sample-food',
      'Spanish 1 food words',
      'Spanish',
      'Common foods and drinks, each with its article.',
      food,
    ),
  ]
}
