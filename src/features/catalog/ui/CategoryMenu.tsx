import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';

import { categories, flatten } from '@/features/catalog';
import { useText } from '@/shared/i18n';
import { ErrorBox, Loading, Modal } from '@/shared/ui/feedback';
export default function CategoryMenu({ close }: { close: () => void }) {
  const t = useText(),
    q = useQuery({ queryKey: ['categories'], queryFn: categories, staleTime: 30000 });
  return (
    <Modal open onOpen={close} title={t('Categories')}>
      {q.isPending && <Loading />}
      <ErrorBox error={q.error} retry={q.refetch} />
      <Link to="/products" search={{ sort: 'newest' }} onClick={close}>
        {t('All products')}
      </Link>
      {q.data?.data.map((root) => (
        <section key={root.id}>
          <h2>{root.name}</h2>
          <div className="rail">
            {flatten([root]).map((c) => (
              <Link
                key={c.id}
                to="/products"
                search={{ category: c.id, sort: 'newest' }}
                onClick={close}
              >
                {c.name}
              </Link>
            ))}
          </div>
        </section>
      ))}
    </Modal>
  );
}
