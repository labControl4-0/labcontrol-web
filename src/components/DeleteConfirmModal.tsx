import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface DeleteConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  itemName: string;
  itemType: 'sector' | 'machine';
  // Machines that go away with a sector
  cascadeNames?: string[];
}

const MAX_LISTED = 5;

const listNames = (names: string[]) => {
  const shown = names.slice(0, MAX_LISTED).join(', ');
  const rest = names.length - MAX_LISTED;
  return rest > 0 ? `${shown} and ${rest} more` : shown;
};

const deleteSummary = (itemType: 'sector' | 'machine', itemName: string, cascadeNames: string[] = []) => {
  const label = itemName || (itemType === 'sector' ? 'Untitled sector' : 'Untitled machine');
  if (itemType === 'machine') {
    return {
      title: `Delete machine "${label}"?`,
      description: 'The machine and its position on the floor plan will be removed. This cannot be undone.',
    };
  }
  if (cascadeNames.length === 0) {
    return {
      title: `Delete sector "${label}"?`,
      description: 'The sector has no machines. Its outline will be removed. This cannot be undone.',
    };
  }
  const count = cascadeNames.length === 1 ? '1 machine' : `${cascadeNames.length} machines`;
  return {
    title: `Delete sector "${label}" and its ${count}?`,
    description: `These machines will also be deleted: ${listNames(cascadeNames)}. This cannot be undone.`,
  };
};

const DeleteConfirmModal = ({ isOpen, onClose, onConfirm, itemName, itemType, cascadeNames }: DeleteConfirmModalProps) => {
  const { title, description } = deleteSummary(itemType, itemName, cascadeNames);

  return (
    <AlertDialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent translate="no">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive"
          >
            Delete {itemType}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default DeleteConfirmModal;
