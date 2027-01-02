import { useMemo, useEffect, useState } from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useParams,
} from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { patients, RestError, type Session } from "./rest";
import {
  PatientContext,
  Failure,
  usePatients,
} from "./components/patient/shared";
import { Registry, initial } from "./components/patient/Registry";
import { Detail } from "./components/patient/Detail";
import { PatientForm } from "./components/patient/PatientForm";

function RecordPage({ edit = false }: { edit?: boolean }) {
  const { id = "" } = useParams(),
    { api } = usePatients();
  const query = useQuery({
    queryKey: ["patient", id, edit ? "edit" : "view"],
    queryFn: ({ signal }) => api.detail(id, signal),
    refetchOnReconnect: false,
  });
  if (query.isError)
    return <Failure error={query.error} retry={query.refetch} />;
  return (
    <>
      <h1>{edit ? "Sửa bệnh nhân" : "Chi tiết bệnh nhân"}</h1>
      {query.isPending ? (
        <div role="status" className="rounded-lg bg-muted p-6">
          Đang tải…
        </div>
      ) : edit ? (
        <PatientForm key={id} patient={query.data} />
      ) : (
        <Detail key={id} patient={query.data} />
      )}
    </>
  );
}
function Pages() {
  const { can } = usePatients();
  const [filters, set] = useState(initial);
  const { pathname } = useLocation();
  const read = can("read"),
    list = read && can("search");
  const denied = <Failure error={new RestError(403)} />;
  return (
    <>
      {pathname !== "/patients" && list && (
        <Link to="/patients">← Danh sách bệnh nhân</Link>
      )}
      <Routes>
        <Route path="/" element={<Navigate replace to="/patients" />} />
        <Route
          path="/patients"
          element={list ? <Registry filters={filters} set={set} /> : denied}
        />
        <Route
          path="/patients/new"
          element={
            can("create") ? (
              <>
                <h1>Thêm bệnh nhân</h1>
                <PatientForm />
              </>
            ) : (
              denied
            )
          }
        />
        <Route path="/patients/:id" element={read ? <RecordPage /> : denied} />
        <Route
          path="/patients/:id/edit"
          element={read && can("update") ? <RecordPage edit /> : denied}
        />
        <Route
          path="/done"
          element={
            can("create") ? (
              <Link to="/patients/new">Thêm bệnh nhân khác</Link>
            ) : (
              denied
            )
          }
        />
        <Route path="*" element={<p>Không tìm thấy</p>} />
      </Routes>
    </>
  );
}
type Props = {
  session: Session | null;
  transport?: typeof fetch;
  issuer?: string;
  onDenied?: (status: number) => void;
};
export function App({
  session,
  transport,
  onDenied,
  issuer = import.meta.env.VITE_MRN_SYSTEM ?? "",
}: Props) {
  const scope = useMemo(
    () => crypto.randomUUID(),
    [session, transport, issuer],
  );
  if (!session?.principal || !session.tenantId || !session.accessToken)
    return <p>Vui lòng đăng nhập</p>;
  return (
    <Workspace
      key={scope}
      session={session}
      transport={transport}
      issuer={issuer}
      onDenied={onDenied}
    />
  );
}
function Workspace({
  session,
  transport,
  issuer,
  onDenied,
}: Props & { session: Session; issuer: string }) {
  const [message, notice] = useState("");
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: 0, refetchOnWindowFocus: false },
          mutations: { retry: false },
        },
      }),
  );
  const [controller] = useState(() => new AbortController());
  useEffect(
    () => () => {
      controller.abort();
      client.clear();
    },
    [controller, client],
  );
  const can = (permission: string) =>
    session.permissions.includes("patient:" + permission);
  const api = patients(
    session,
    transport,
    transport ? "/api/v1" : undefined,
    onDenied,
  );
  return (
    <QueryClientProvider client={client}>
      <PatientContext.Provider
        value={{ api, issuer, can, signal: controller.signal, notice }}
      >
        <main className="mx-auto grid max-w-container-content gap-6 p-4 wrap-anywhere md:p-6 lg:p-10">
          {message && (
            <div
              role="status"
              className="flex items-center justify-between rounded-md border bg-card p-3"
            >
              {message}
              <button
                className="min-h-control-sm px-2"
                onClick={() => notice("")}
              >
                Đóng
              </button>
            </div>
          )}
          <Pages />
        </main>
      </PatientContext.Provider>
    </QueryClientProvider>
  );
}
