import EmptyState from './EmptyState.jsx'

/**
 * Bảng dữ liệu. columns: [{ key, header, render?(row), align?: 'right' | 'center' }]. rowKey(row) trả khóa duy nhất.
 * onRowClick: cả dòng bấm được (dòng có tabIndex, Enter mở). Rỗng thì hiện EmptyState (emptyTitle / emptyHint).
 * Màn hẹp: bảng cuộn ngang trong khung riêng của nó, không kéo ngang cả trang.
 * @param {{ columns: { key: string, header: string, render?: (row: any) => import('react').ReactNode, align?: 'right' | 'center' }[], rows: any[], rowKey: (row: any) => string, onRowClick?: (row: any) => void, emptyTitle?: string, emptyHint?: string, caption?: string }} props
 */
export default function DataTable({ columns, rows, rowKey, onRowClick, emptyTitle = 'Chưa có dữ liệu', emptyHint, caption }) {
  if (!rows.length) return <EmptyState title={emptyTitle} hint={emptyHint} />
  return (
    <div className="td-table-wrap">
      <table className="td-table">
        {caption && <caption className="td-sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" style={c.align ? { textAlign: c.align } : undefined}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              className={onRowClick ? 'is-clickable' : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={onRowClick ? (e) => e.key === 'Enter' && onRowClick(row) : undefined}
            >
              {columns.map((c) => (
                <td key={c.key} style={c.align ? { textAlign: c.align } : undefined}>
                  {c.render ? c.render(row) : row[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
