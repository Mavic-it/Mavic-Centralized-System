import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Restore the inquiry reference generator when an older deployment missed it. */
export class InquiryReferenceFunctionRepair1795910404000
  implements MigrationInterface
{
  name = 'InquiryReferenceFunctionRepair1795910404000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE SEQUENCE IF NOT EXISTS inquiry_reference_seq;
      LOCK TABLE inquiries IN SHARE ROW EXCLUSIVE MODE;

      WITH reference_state AS (
        SELECT
          (SELECT last_value FROM inquiry_reference_seq) AS sequence_value,
          (SELECT is_called FROM inquiry_reference_seq) AS sequence_called,
          COALESCE((
            SELECT max(substring(reference FROM '^INQ-[0-9]{4}-([0-9]+)$')::bigint)
            FROM inquiries
            WHERE reference ~ '^INQ-[0-9]{4}-[0-9]+$'
          ), 0) AS max_reference
      )
      SELECT setval(
        'inquiry_reference_seq',
        GREATEST(sequence_value, max_reference, 1),
        sequence_called OR max_reference >= sequence_value
      )
      FROM reference_state;

      CREATE OR REPLACE FUNCTION next_inquiry_reference()
      RETURNS text
      LANGUAGE sql
      VOLATILE
      AS $$
        SELECT 'INQ-' || to_char(now() AT TIME ZONE 'Asia/Manila', 'YYYY') || '-' ||
          lpad(value, greatest(6, length(value)), '0')
        FROM (SELECT nextval('inquiry_reference_seq')::text AS value) AS sequence_value
      $$;
    `);
  }

  async down(): Promise<void> {
    throw new Error(
      'Retain the inquiry reference generator and issued reference sequence.',
    );
  }
}
