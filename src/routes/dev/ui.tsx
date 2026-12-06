import { createFileRoute, notFound } from '@tanstack/react-router';
import { useState } from 'react';

import {
  Avatar,
  Badge,
  Button,
  Combobox,
  Countdown,
  Drawer,
  Input,
  Kbd,
  LanguageSwitch,
  NumberTicker,
  Select,
  Sheet,
  Stepper,
  Tabs,
  ThemeToggle,
  Timeline,
} from '@/shared/ui/controls';
import { Empty, Loading, Modal } from '@/shared/ui/feedback';
import { toast } from '@/shared/ui/Toast';
import { Tooltip } from '@/shared/ui/Tooltip';
export const Route = createFileRoute('/dev/ui')({
  beforeLoad: () => {
    if (!import.meta.env.DEV) notFound({ throw: true });
  },
  component: Gallery,
});
function Gallery() {
  const [n, set] = useState(1),
    [dialog, open] = useState(''),
    [tab, choose] = useState('Light');
  return (
    <section>
      <h1>Aghigh UI</h1>
      <LanguageSwitch />
      <ThemeToggle />
      {(['rtl', 'ltr'] as const).map((dir) => (
        <div dir={dir} className="panel gallery-demo" data-theme={tab.toLowerCase()} key={dir}>
          <h2>{dir.toUpperCase()}</h2>
          <Button
            tone="primary"
            onClick={() => {
              toast.success('Aghigh');
            }}
          >
            Toast
          </Button>
          <Input label="Input" />
          <Select label="Select">
            <option>IRR</option>
          </Select>
          <Combobox label="Currency" options={['IRR', 'USD']} />
          <Tabs label="Theme" items={['Light', 'Dark']} value={tab} onChange={choose} />
          <Tooltip label="Aghigh Web">
            <button>Tooltip</button>
          </Tooltip>
          <Badge>IRR</Badge>
          <Avatar name="عقیق" />
          <Kbd>Ctrl K</Kbd>
          <NumberTicker value={BigInt(n)} format={String} />
          <Stepper value={n} onChange={set} max={10} label="Quantity" />
          <Countdown seconds={n * 60} />
          <Timeline
            steps={[
              { key: '1', label: 'Pending' },
              { key: '2', label: 'Reserved' },
            ]}
            current="1"
          />
          <Empty>∅</Empty>
          <Loading />
          <table>
            <thead>
              <tr>
                <th>Currency</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>IRR</td>
              </tr>
            </tbody>
          </table>
          {['Dialog', 'Sheet', 'Drawer'].map((s) => (
            <Button
              key={s}
              onClick={() => {
                open(s);
              }}
            >
              {s}
            </Button>
          ))}
        </div>
      ))}
      {(
        [
          ['Dialog', Modal],
          ['Sheet', Sheet],
          ['Drawer', Drawer],
        ] as const
      ).map(([name, Panel]) => (
        <Panel
          key={name}
          open={dialog === name}
          onOpen={() => {
            open('');
          }}
          title={name}
        >
          <Button
            onClick={() => {
              open('');
            }}
          >
            Close
          </Button>
        </Panel>
      ))}
    </section>
  );
}
