import { createHashRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { Layout } from './components/Layout'
import { SavedSet } from './components/SetLoader'
import { Home } from './pages/Home'
import { NotFound } from './pages/NotFound'
import { SetPage } from './pages/SetPage'

const router = createHashRouter([
  {
    element: <Layout />,
    errorElement: <NotFound crashed />,
    children: [
      { path: '/', element: <Home /> },
      {
        path: '/set/:id',
        element: <SavedSet />,
        children: [{ index: true, element: <SetPage /> }],
      },
      { path: '*', element: <NotFound /> },
    ],
  },
])

export function App() {
  return <RouterProvider router={router} />
}
