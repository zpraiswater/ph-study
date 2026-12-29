import { createHashRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Layout } from './components/Layout'
import { BuiltInSet, SavedSet, SharedSet, ShortLinkSet } from './components/SetLoader'
import { CodePage, KeepPage } from './pages/CodePages'
import { CopyPage } from './pages/CopyPage'
import { EditSetPage, NewSetPage } from './pages/EditPage'
import { Flashcards } from './pages/Flashcards'
import { Home } from './pages/Home'
import { ImportPage } from './pages/ImportPage'
import { Learn } from './pages/Learn'
import { Match } from './pages/Match'
import { NotFound } from './pages/NotFound'
import { PracticeTest } from './pages/PracticeTest'
import { SetPage } from './pages/SetPage'
import { SharePage } from './pages/SharePage'
import { SignInPage, SignOutPage } from './pages/SignInPage'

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
      { path: '/code', element: <CodePage /> },
      { path: '/copy', element: <CopyPage /> },
      { path: '/signin', element: <SignInPage /> },
      { path: '/signout', element: <SignOutPage /> },
      {
        path: '/set/:id',
        element: <SavedSet />,
        children: [
          { index: true, element: <SetPage /> },
          { path: 'edit', element: <EditSetPage /> },
          { path: 'share', element: <SharePage /> },
          ...studyModes,
        ],
      },
      {
        path: '/s/:shareId',
        element: <ShortLinkSet />,
        children: [
          { index: true, element: <SetPage /> },
          { path: 'keep', element: <KeepPage /> },
          ...studyModes,
        ],
      },
      {
        path: '/shared/:code',
        element: <SharedSet />,
        children: [{ index: true, element: <SetPage /> }, ...studyModes],
      },
      {
        path: '/sets/:name',
        element: <BuiltInSet />,
        children: [{ index: true, element: <SetPage /> }, ...studyModes],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
