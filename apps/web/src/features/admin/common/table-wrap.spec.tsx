// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TableWrap } from './ui';

afterEach(cleanup);

const table = (title: string, rows: string[]) => (
  <TableWrap>
    <thead>
      <tr>
        <th>{title}</th>
        <th />
      </tr>
    </thead>
    <tbody>
      {rows.map((r) => (
        <tr key={r}>
          <td>{r}</td>
          <td>edit</td>
        </tr>
      ))}
    </tbody>
  </TableWrap>
);

describe('TableWrap', () => {
  it('labels each cell with its column title for the phone cards', () => {
    render(table('Login', ['ali']));
    expect(screen.getByText('ali').dataset.label).toBe('Login');
    expect(screen.getByText('edit').dataset.label).toBe('');
    expect(screen.getAllByRole('cell')).toHaveLength(2);
  });

  it('follows new rows and a language change', () => {
    const { rerender } = render(table('Login', ['ali']));
    rerender(table('Логин', ['ali', 'vali']));
    expect(screen.getByText('ali').dataset.label).toBe('Логин');
    expect(screen.getByText('vali').dataset.label).toBe('Логин');
  });
});
