import { useEffect, useMemo } from "react";
import { Link, Navigate, Routes, Route, useParams } from "react-router-dom";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import i18next from "i18next";
import { patients, RestError, type Session } from "./rest";

const vi = {
  list: "Bệnh nhân",
  detail: "Chi tiết bệnh nhân",
  create: "Thêm bệnh nhân",
  edit: "Sửa bệnh nhân",
  login: "Vui lòng đăng nhập",
  denied: "Không có quyền truy cập",
  missing: "Không tìm thấy",
  loading: "Đang tải",
  failure: "Không thể tải dữ liệu",
  conflict: "Phiên bản đã thay đổi",
};
void i18next.init({
  lng: "vi",
  resources: { vi: { translation: vi } },
  initAsync: false,
});
const t = (key: keyof typeof vi) => i18next.t(key);

type Api = ReturnType<typeof patients>;
function errorMessage(error: unknown) {
  return (
    <p role="alert">{t(error instanceof RestError ? error.kind : "failure")}</p>
  );
}
function List({ api }: { api: Api }) {
  const query = useQuery({
    queryKey: ["patients"],
    queryFn: ({ signal }) => api.list(signal),
  });
  if (query.isError) return errorMessage(query.error);
  if (query.isPending) return <p>{t("loading")}</p>;
  return (
    <ul>
      {query.data.content.map((row) => (
        <li key={row.id}>
          <Link to={"/patients/" + row.id}>
            {row.displayName || t("detail")}
          </Link>
        </li>
      ))}
    </ul>
  );
}
function RecordView({ api, edit }: { api: Api; edit: boolean }) {
  const { id = "" } = useParams();
  const query = useQuery({
    queryKey: ["patients", id],
    queryFn: ({ signal }) => api.detail(id, signal),
  });
  if (query.isError) return errorMessage(query.error);
  if (query.isPending) return <p>{t("loading")}</p>;
  const name = query.data.names[0];
  return (
    <>
      <p>{name?.text ?? name?.family}</p>
      {edit && <Link to={"/patients/" + id + "/edit"}>{t("edit")}</Link>}
    </>
  );
}

type Props = { session: Session | null; transport?: typeof fetch };
export function App({ session, transport }: Props) {
  const { client, scope } = useMemo(
    () => ({
      scope: crypto.randomUUID(),
      client: new QueryClient({
        defaultOptions: {
          queries: { retry: false, gcTime: 0, refetchOnWindowFocus: false },
        },
      }),
    }),
    [session, transport],
  );
  useEffect(() => () => client.clear(), [client]);
  if (!session?.principal || !session.tenantId || !session.accessToken)
    return <p>{t("login")}</p>;
  const api = patients(session, transport, transport ? "/api/v1" : undefined);
  const can = (permission: string) =>
    session.permissions.includes("patient:" + permission);
  const read = can("read"),
    search = read && can("search"),
    edit = read && can("update");
  const denied = <p role="alert">{t("denied")}</p>;
  return (
    <QueryClientProvider client={client} key={scope}>
      <nav>
        {search && <Link to="/patients">{t("list")}</Link>}{" "}
        {can("create") && <Link to="/patients/new">{t("create")}</Link>}
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<Navigate replace to="/patients" />} />
          <Route
            path="/patients"
            element={
              search ? (
                <>
                  <h1>{t("list")}</h1>
                  <List api={api} />
                </>
              ) : (
                denied
              )
            }
          />
          <Route
            path="/patients/new"
            element={can("create") ? <h1>{t("create")}</h1> : denied}
          />
          <Route
            path="/patients/:id"
            element={
              read ? (
                <>
                  <h1>{t("detail")}</h1>
                  <RecordView api={api} edit={edit} />
                </>
              ) : (
                denied
              )
            }
          />
          <Route
            path="/patients/:id/edit"
            element={
              edit ? (
                <>
                  <h1>{t("edit")}</h1>
                  <RecordView api={api} edit={false} />
                </>
              ) : (
                denied
              )
            }
          />
          <Route path="*" element={<p>{t("missing")}</p>} />
        </Routes>
      </main>
    </QueryClientProvider>
  );
}
