import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeFetch, renderWithSession } from '../test-utils';
import { useAction } from '../useAction';
import { DetailPanel, PauseOrResume, type DetailProps } from './Detail';
import { filled, FormCard, SelectField, TextField, type CreateProps } from './Form';
import { byId, ItemTable } from './ItemTable';
import { allOf, RegisterPage } from './RegisterPage';
import { AssignForm, Comments } from './Ticket';

beforeEach(() => sessionStorage.clear());

interface Lamp { id: string; name: string; room: 'HALL' | 'ATTIC' }
type LampFilter = { room?: 'HALL' | 'ATTIC' };

const nothing = fakeFetch(() => undefined).impl;

function Detail({ id, onClose, onChanged }: DetailProps) {
  return <DetailPanel label="Lamp detail" title={id} onClose={onClose}><button onClick={onChanged}>change it</button></DetailPanel>;
}

function Create({ onCreated, onCancel }: CreateProps<Lamp>) {
  return <><button onClick={() => onCreated({ id: 'new', name: 'New', room: 'HALL' })}>make it</button><button onClick={onCancel}>give up</button></>;
}

function registry(lamps: Lamp[] = [{ id: 'a', name: 'Lantern', room: 'HALL' }, { id: 'b', name: 'Torch', room: 'ATTIC' }], { creates = true, route = '/' } = {}) {
  const load = vi.fn(async ({ room }: LampFilter) => lamps.filter((lamp) => !room || lamp.room === room));
  const numbers = vi.fn(async () => lamps.length);
  renderWithSession(
    <RegisterPage
      title="Lamps" intro="What gives light." table="Every lamp" empty="No lamp here."
      summary={{ load: numbers, tiles: (total) => [['Total', total]] }}
      load={(filter: LampFilter) => allOf(load(filter))}
      filters={[{ name: 'room', label: 'Room', any: 'Any room', options: ['HALL', 'ATTIC'], text: (room) => room.toLowerCase() }]}
      columns={[{ head: 'Lamp', cell: (lamp) => lamp.name }, { head: 'Room', cell: (lamp) => lamp.room }]}
      create={creates ? { label: 'New lamp', form: (props) => <Create {...props} /> } : undefined}
      detail={(props) => <Detail {...props} />}
    />, nothing, undefined, route);
  return { load, numbers, user: userEvent.setup() };
}

describe('RegisterPage', () => {
  it('shows the numbers, the list and how many are in it; the numbers are a dash until they arrive', async () => {
    registry();
    const tiles = within(screen.getByLabelText('Summary'));
    expect(tiles.getByText('Total').previousElementSibling).toHaveTextContent('-');
    expect(await screen.findByRole('button', { name: 'Lantern' })).toBeInTheDocument();
    expect(tiles.getByText('Total').previousElementSibling).toHaveTextContent('2');
    expect(within(screen.getByRole('table', { name: 'Every lamp' })).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByText('2 shown')).toBeInTheDocument();
  });

  it('narrows the list and not the numbers, and choosing "any" asks for everything again', async () => {
    const { user, load, numbers } = registry();
    await screen.findByRole('button', { name: 'Torch' });
    await user.selectOptions(screen.getByLabelText('Room'), 'hall');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Torch' })).not.toBeInTheDocument());
    expect(load).toHaveBeenLastCalledWith({ room: 'HALL' });
    await user.selectOptions(screen.getByLabelText('Room'), 'Any room');
    expect(await screen.findByRole('button', { name: 'Torch' })).toBeInTheDocument();
    expect(load.mock.lastCall?.[0].room).toBeUndefined();
    expect(numbers).toHaveBeenCalledTimes(1);
  });

  it('opens an item, marks its row, reads everything again when it changes, and closes it', async () => {
    const { user, load, numbers } = registry();
    await user.click(await screen.findByRole('button', { name: 'Lantern' }));
    const detail = screen.getByRole('complementary', { name: 'Lamp detail' });
    expect(within(detail).getByRole('heading', { name: 'a' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Lantern' }).closest('tr')).toHaveClass('selected');
    await user.click(within(detail).getByRole('button', { name: 'change it' }));
    await waitFor(() => expect(numbers).toHaveBeenCalledTimes(2));
    expect(load).toHaveBeenCalledTimes(2);
    await user.click(within(detail).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
  });

  it('opens the item of its address', async () => {
    registry(undefined, { route: '/?item=b' });
    expect(await screen.findByRole('heading', { name: 'b' })).toBeInTheDocument();
  });

  it('makes a new item and opens it, or gives up', async () => {
    const { user, numbers } = registry();
    const button = screen.getByRole('button', { name: 'New lamp' });
    await user.click(button);
    expect(button).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'give up' }));
    expect(button).toBeEnabled();
    await user.click(button);
    await user.click(screen.getByRole('button', { name: 'make it' }));
    expect(await screen.findByRole('heading', { name: 'new' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'make it' })).not.toBeInTheDocument();
    expect(numbers).toHaveBeenCalledTimes(2);
  });

  it('says so when the list is empty, and has no button where nobody makes items by hand', async () => {
    registry([], { creates: false });
    expect(await screen.findByText('No lamp here.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'New lamp' })).not.toBeInTheDocument();
  });
});

describe('the detail over the list, on a narrow screen', () => {
  const narrow = (matches: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches, media: query }));
  afterEach(() => vi.unstubAllGlobals());

  it('takes the focus, closes with Escape and gives the focus back to what opened it', async () => {
    narrow(true);
    const { user } = registry();
    const lantern = await screen.findByRole('button', { name: 'Lantern' });
    await user.click(lantern);
    expect(screen.getByRole('complementary', { name: 'Lamp detail' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(lantern).toHaveFocus();
  });

  it('beside the list it leaves the focus where it is, and Escape alone', async () => {
    narrow(false);
    const { user } = registry();
    const lantern = await screen.findByRole('button', { name: 'Lantern' });
    await user.click(lantern);
    expect(lantern).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('complementary', { name: 'Lamp detail' })).toBeInTheDocument();
  });
});

describe('ItemTable', () => {
  it('is a plain table when nothing opens: no link, no marked row, and a column with no name', () => {
    renderWithSession(<ItemTable label="Plain" items={[{ id: 'a' }]} columns={[{ cell: (item) => item.id, className: 'code' }]} rowKey={byId} />, nothing);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'a' })).toHaveClass('code');
    expect(screen.getByRole('cell', { name: 'a' }).closest('tr')).not.toHaveClass('selected');
  });
});

describe('FormCard', () => {
  it('sends nothing while the check has something to say, and says it', async () => {
    const user = userEvent.setup();
    const send = vi.fn(async () => {});
    let wrong: string | undefined = '"x" is not an id.';
    renderWithSession(<FormCard label="Lamp" submitLabel="Send" ready check={() => wrong} onSubmit={send} onCancel={() => {}}><p>fields</p></FormCard>, nothing);
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.getByRole('alert')).toHaveTextContent('"x" is not an id.');
    expect(send).not.toHaveBeenCalled();
    wrong = undefined;
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe('the pieces of a ticket', () => {
  const PERSON = '0a0a0a0a-0000-4000-8000-000000000001';

  it('a refused comment or assignment keeps what was typed; a done one clears it', async () => {
    const user = userEvent.setup();
    const answers = [false, true, false, true];
    const act = vi.fn(async (..._: unknown[]) => answers.shift()!);
    renderWithSession(<><Comments comments={[]} open busy={false} internalToo onComment={act} /><AssignForm busy={false} onAssign={act} /></>, nothing);
    const text = screen.getByLabelText(/^Comment/);
    await user.type(text, ' it blinks ');
    await user.click(screen.getByLabelText(/^Internal/));
    await user.click(screen.getByRole('button', { name: 'Add comment' }));
    expect(act).toHaveBeenLastCalledWith('it blinks', true);
    expect(text).toHaveValue(' it blinks ');
    await user.click(screen.getByRole('button', { name: 'Add comment' }));
    await waitFor(() => expect(text).toHaveValue(''));

    const person = screen.getByLabelText(/user id/);
    await user.type(person, 'ana');
    expect(screen.getByRole('button', { name: 'Assign' })).toBeDisabled();
    await user.clear(person);
    await user.type(person, PERSON);
    await user.click(screen.getByRole('button', { name: 'Assign' }));
    expect(act).toHaveBeenLastCalledWith(PERSON);
    expect(person).toHaveValue(PERSON);
    await user.click(screen.getByRole('button', { name: 'Assign' }));
    await waitFor(() => expect(person).toHaveValue(''));
  });
});

describe('useAction', () => {
  function Buttons({ action, after }: { action: () => Promise<unknown>; after: () => void }) {
    const { run, busy, error } = useAction(after);
    return <><button disabled={busy} onClick={() => void run(action)}>go</button><p role="alert">{error?.message}</p></>;
  }

  it('keeps the reason of a refusal until the next try, and calls after either way', async () => {
    const user = userEvent.setup();
    const after = vi.fn();
    const action = vi.fn<() => Promise<unknown>>().mockRejectedValueOnce('not now').mockResolvedValueOnce(undefined);
    renderWithSession(<Buttons action={action} after={after} />, nothing);
    await user.click(screen.getByRole('button', { name: 'go' }));
    expect(await screen.findByText('not now')).toBeInTheDocument();
    expect(after).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'go' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeEmptyDOMElement());
    expect(after).toHaveBeenCalledTimes(2);
  });

  it('is busy while an action runs', async () => {
    const user = userEvent.setup();
    let finish = () => {};
    renderWithSession(<Buttons action={() => new Promise<void>((resolve) => { finish = resolve; })} after={() => {}} />, nothing);
    await user.click(screen.getByRole('button', { name: 'go' }));
    expect(screen.getByRole('button', { name: 'go' })).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.getByRole('button', { name: 'go' })).toBeEnabled());
  });
});

describe('PauseOrResume', () => {
  it('pauses what is active and resumes anything else', async () => {
    const user = userEvent.setup();
    const onControl = vi.fn();
    renderWithSession(<><PauseOrResume status="ACTIVE" busy={false} onControl={onControl} /><PauseOrResume status="PAUSED" busy={false} onControl={onControl} /></>, nothing);
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    await user.click(screen.getByRole('button', { name: 'Resume' }));
    expect(onControl.mock.calls).toEqual([['pause'], ['resume']]);
  });
});

describe('FormCard', () => {
  it('sends nothing until it is ready, not even with Enter, and shows why it was refused', async () => {
    const user = userEvent.setup();
    const send = vi.fn(async () => { throw new Error('That name is taken.'); });
    const { rerender } = renderWithSession(<FormCard label="New lamp" submitLabel="Create" ready={false} onSubmit={send} onCancel={() => {}}><input aria-label="Name" /></FormCard>, nothing);
    await user.type(screen.getByLabelText('Name'), 'x{Enter}');
    expect(send).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
    rerender(<FormCard label="New lamp" submitLabel="Create" ready onSubmit={send} onCancel={() => {}} inDetail><input aria-label="Name" /></FormCard>);
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That name is taken.');
    expect(screen.getByRole('heading', { name: 'New lamp', level: 3 })).toBeInTheDocument();
  });

  it('has fields that give their value, and a choice of nothing where there is one', async () => {
    const user = userEvent.setup();
    const onText = vi.fn();
    const onChoice = vi.fn();
    renderWithSession(<><TextField label="Name" value="" onChange={onText} maxLength={3} /><SelectField label="Room" value="HALL" onChange={onChoice} options={['HALL', 'ATTIC']} none="No room" /></>, nothing);
    await user.type(screen.getByLabelText('Name'), 'a');
    expect(onText).toHaveBeenCalledWith('a');
    expect(screen.getByLabelText('Name')).toHaveAttribute('maxlength', '3');
    await user.selectOptions(screen.getByLabelText('Room'), 'No room');
    expect(onChoice).toHaveBeenCalledWith('');
  });

  it('takes spaces for nothing', () => {
    expect(filled('a', ' b')).toBe(true);
    expect(filled('a', ' ')).toBe(false);
  });
});
