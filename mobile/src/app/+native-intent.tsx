import { Platform } from 'react-native';

import { invitationCode, INVITATION_ROUTE, receiveInvitation } from '@/lib/group-invitation';
import { sharedListPath } from '@/lib/share-list';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  try {
    if (Platform.OS === 'android') {
      const code = invitationCode(path);
      if (code !== undefined) {
        const accepted = receiveInvitation(code);
        return accepted || initial ? INVITATION_ROUTE : null;
      }
    }
    return sharedListPath(path) ?? path;
  } catch {
    return path;
  }
}
