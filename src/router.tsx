import {
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
  Outlet,
} from "@tanstack/react-router";
import FileUpload from "./FileUpload";
import SpreadsheetList from "./SpreadsheetList";
import SpreadsheetEditor from "./SpreadsheetEditor";

const rootRoute = createRootRoute({
  component: function RootLayout() {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Outlet />
      </div>
    );
  },
});

const listRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: function ListPage() {
    return (
      <main className="mx-auto max-w-6xl p-4">
        <header className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-slate-800 dark:text-slate-100">
                Wedstrijdformulieren
              </h1>
              <p className="mt-2 text-slate-600 dark:text-slate-300">
                Upload, view and edit Excel spreadsheets
              </p>
            </div>
          </div>
        </header>
        <div className="space-y-6">
          <FileUpload />
          <SpreadsheetList />
        </div>
      </main>
    );
  },
});

export const spreadsheetRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/spreadsheets/$spreadsheetId",
  component: SpreadsheetEditor,
});

const routeTree = rootRoute.addChildren([listRoute, spreadsheetRoute]);

const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

export function Router() {
  return <RouterProvider router={router} />;
}
