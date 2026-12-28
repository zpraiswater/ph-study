import { createHashRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Layout } from './components/Layout'
import { SavedSet } from './components/SetLoader'
import { EditSetPage, NewSetPage } from './pages/EditPage'
import { Flashcards } from './pages/Flashcards'
import { Home } from './pages/Home'
import { ImportPage } from './pages/ImportPage'
import { Learn } from './pages/Learn'
import { Match } from './pages/Match'
import { NotFound } from './pages/NotFound'
import { PracticeTest } from './pages/PracticeTest'
import { SetPage } from './pages/SetPage'

/** Each needs a line in `modes` in SetPage.tsx too. */
const studyModes = [
  { path: 'flashcards', element: <Flashcards /> },
  { path: 'learn', element: <Learn /> },
  { path: 'test', element: <PracticeTest /> },
  { path: 'match', element: <Match /> },
]

const router = createHashRouter([
  {
    element: <Layout />,
    errorElement: <NotFound crashed />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/new', element: <NewSetPage /> },
      { path: '/import', element: <ImportPage /> },
      {
        path: '/set/:id',
        element: <SavedSet />,
        children: [
          { index: true, element: <SetPage /> },
          { path: 'edit', element: <EditSetPage /> },
          ...studyModes,
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
