import { defineRouteConfig } from "@medusajs/admin-sdk";
import { ArrowRightMini, PencilSquare, Trash } from "@medusajs/icons";
import {
  Badge,
  Container,
  createDataTableColumnHelper,
  DataTable,
  type DataTablePaginationState,
  type DataTableSortingState,
  Heading,
  Text,
  toast,
  useDataTable,
  usePrompt,
} from "@medusajs/ui";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { CreateRedirectForm } from "../../../components/create-redirect-form";
import { EditRedirectForm } from "../../../components/edit-redirect-form";
import { ImportRedirectsForm } from "../../../components/import-redirects-form";
import { useDeleteRedirect, useRedirects } from "../../../lib/queries";
import type { Redirect } from "../../../lib/types";

const PAGE_SIZE = 20;

const columnHelper = createDataTableColumnHelper<Redirect>();

const isPermanent = (code: number) => code === 301 || code === 308;

const RedirectsPage = () => {
  const { t } = useTranslation();
  const prompt = usePrompt();
  const remove = useDeleteRedirect();
  const [editing, setEditing] = useState<Redirect | null>(null);
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<DataTableSortingState | null>(null);
  const [pagination, setPagination] = useState<DataTablePaginationState>({
    pageIndex: 0,
    pageSize: PAGE_SIZE,
  });

  const { data, isLoading, error } = useRedirects({
    q: search,
    limit: pagination.pageSize,
    offset: pagination.pageIndex * pagination.pageSize,
    order: sorting ? `${sorting.desc ? "-" : ""}${sorting.id}` : undefined,
  });

  useEffect(() => {
    if (error) {
      toast.error(
        t("topojsRedirects.toast.loadFailed", { message: error.message }),
      );
    }
  }, [error, t]);

  const columns = useMemo(() => {
    const confirmDelete = async (redirect: Redirect) => {
      const ok = await prompt({
        title: t("topojsRedirects.deletePrompt.title"),
        description: t("topojsRedirects.deletePrompt.description", {
          path: redirect.path,
        }),
        confirmText: t("topojsRedirects.deletePrompt.confirm"),
        cancelText: t("actions.cancel"),
      });

      if (!ok) {
        return;
      }

      remove.mutate(redirect.id, {
        onSuccess: () => toast.success(t("topojsRedirects.toast.deleted")),
        onError: (err) =>
          toast.error(
            t("topojsRedirects.toast.deleteFailed", { message: err.message }),
          ),
      });
    };

    return [
      columnHelper.accessor("path", {
        header: t("topojsRedirects.columns.path"),
        enableSorting: true,
        sortLabel: t("topojsRedirects.columns.path"),
        cell: ({ getValue }) => (
          <span className="block max-w-[320px] truncate" title={getValue()}>
            {getValue()}
          </span>
        ),
      }),
      columnHelper.display({
        id: "arrow",
        cell: () => <ArrowRightMini className="text-ui-fg-muted" />,
      }),
      columnHelper.accessor("target", {
        header: t("topojsRedirects.columns.target"),
        enableSorting: true,
        sortLabel: t("topojsRedirects.columns.target"),
        cell: ({ getValue }) => (
          <span className="block max-w-[320px] truncate" title={getValue()}>
            {getValue()}
          </span>
        ),
      }),
      columnHelper.accessor("status_code", {
        header: t("topojsRedirects.columns.statusCode"),
        enableSorting: true,
        sortLabel: t("topojsRedirects.columns.statusCode"),
        cell: ({ getValue }) => (
          <Badge
            size="2xsmall"
            color={isPermanent(getValue()) ? "green" : "orange"}
          >
            {t(`topojsRedirects.statusCodes.${getValue()}`, {
              defaultValue: String(getValue()),
            })}
          </Badge>
        ),
      }),
      columnHelper.action({
        actions: [
          [
            {
              label: t("actions.edit"),
              icon: <PencilSquare />,
              onClick: ({ row }) => setEditing(row.original),
            },
          ],
          [
            {
              label: t("actions.delete"),
              icon: <Trash />,
              onClick: ({ row }) => confirmDelete(row.original),
            },
          ],
        ],
      }),
    ];
  }, [prompt, remove, t]);

  const table = useDataTable({
    columns,
    data: data?.redirects ?? [],
    getRowId: (redirect) => redirect.id,
    rowCount: data?.count ?? 0,
    isLoading,
    // @medusajs/ui 4.3 hands over the table row here, not the redirect its types promise.
    onRowClick: (_, row) =>
      setEditing((row as unknown as { original: Redirect }).original),
    search: { state: search, onSearchChange: setSearch },
    sorting: { state: sorting, onSortingChange: setSorting },
    pagination: { state: pagination, onPaginationChange: setPagination },
  });

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading level="h1">{t("topojsRedirects.title")}</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            {t("topojsRedirects.subtitle")}
          </Text>
        </div>
        <div className="flex items-center gap-x-2">
          <ImportRedirectsForm />
          <CreateRedirectForm />
        </div>
      </div>
      <DataTable instance={table}>
        <DataTable.Toolbar className="flex items-center justify-end gap-x-2">
          <DataTable.Search placeholder={t("general.search")} />
          <DataTable.SortingMenu />
        </DataTable.Toolbar>
        <DataTable.Table
          emptyState={{
            empty: {
              heading: t("topojsRedirects.empty"),
              description: t("topojsRedirects.emptyHint"),
            },
            filtered: { heading: t("topojsRedirects.noResults") },
          }}
        />
        <DataTable.Pagination />
      </DataTable>
      <EditRedirectForm redirect={editing} onClose={() => setEditing(null)} />
    </Container>
  );
};

// Settings > Redirects.
export const config = defineRouteConfig({
  label: "topojsRedirects.menu",
  translationNs: "translation",
});

export default RedirectsPage;
