import type { CreateEventInput } from '../lib/data';
import { ShowEditorModal } from './show-editor-modal';

// Creation and editing deliberately share the same field definitions and modal.
export function CreateEventModal({ visible, onClose, onSubmit, allowPublishToFeed = true }: { visible: boolean; allowPublishToFeed?: boolean; onClose: () => void; onSubmit: (input: CreateEventInput, publishToFeed: boolean) => Promise<void> }) {
  return <ShowEditorModal visible={visible} onClose={onClose} onCreated={onSubmit} allowPublishToFeed={allowPublishToFeed} />;
}
