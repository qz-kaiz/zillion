import type { Player } from '../core/model';

const KEY = 'zillion.playerId';

/** Anonymous player: a random id kept on this device. No sign-in. */
export function localPlayer(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): Player {
  let id = storage.getItem(KEY);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    id = crypto.randomUUID();
    storage.setItem(KEY, id);
  }
  return { id, displayName: 'You' };
}
