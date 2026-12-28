import { createHashRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Layout } from './components/Layout'
import { SavedSet } from './components/SetLoader'
import { EditSetPage, NewSetPage } from './pages/EditPage'
import { Home } from './pages/Home'
import { ImportPage } from './pages/ImportPage'
import { NotFound } from './pages/NotFound'
import { SetPage } from './pages/SetPage'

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
        ],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
