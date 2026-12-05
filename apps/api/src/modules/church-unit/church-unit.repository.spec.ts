import assert from 'node:assert/strict';
import test from 'node:test';

import { ChurchUnitRepository } from './church-unit.repository';

test('changing assigned courses writes only the changed enrollments and preserves access through another class', async () => {
  const members = ['student', 'shared-student'].map((user_id) => ({
    user_id,
    role: 'member',
    auto_assign_schedule: false,
    user: { id: user_id, username: user_id },
  }));
  const unit = {
    id: 'class',
    type: 'class',
    children: [],
    courses: [{ id: 'removed' }, { id: 'unchanged' }],
    members,
    created_at: new Date(),
    updated_at: new Date(),
  };
  const courseLinks: unknown[] = [];
  const created: unknown[] = [];
  const deleted: unknown[] = [];
  const tx = {
    churchUnit: {
      findUnique: async () => unit,
      findMany: async () => [{
        courses: [{ id: 'removed' }],
        members: [{ user_id: 'shared-student' }],
      }],
      update: async ({ data }: { data: { courses?: unknown } }) => courseLinks.push(data.courses),
    },
    courseAttendance: {
      createMany: async ({ data }: { data: unknown }) => created.push(data),
      deleteMany: async ({ where }: { where: unknown }) => deleted.push(where),
    },
    courseGrade: {
      createMany: async ({ data }: { data: unknown }) => created.push(data),
      deleteMany: async ({ where }: { where: unknown }) => deleted.push(where),
    },
  };
  const repo = new ChurchUnitRepository({
    $transaction: (run: (transaction: typeof tx) => unknown) => run(tx),
  } as never);

  await repo.update(unit.id, {
    assigned_course_ids: ['unchanged', 'added'],
    members: members.map(({ user_id, role }) => ({ user_id, role })),
  });

  assert.deepEqual(courseLinks, [{ connect: [{ id: 'added' }], disconnect: [{ id: 'removed' }] }]);
  assert.deepEqual(deleted, Array(2).fill({ course_id: 'removed', user_id: { in: ['student'] } }));
  const grants = members.map(({ user_id }) => ({ user_id, course_id: 'added' }));
  assert.deepEqual(created, [
    grants.map((grant) => ({ ...grant, status: 'enrolled', overall_score: 0 })),
    grants,
  ]);
});
