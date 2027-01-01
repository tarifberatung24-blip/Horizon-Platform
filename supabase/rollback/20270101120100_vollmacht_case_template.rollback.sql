-- Rollback for 20270101120100_vollmacht_case_template.sql.
-- Documents already signed keep their template, so the row is retired, not deleted.
update public.vollmacht_templates
   set review_status = 'retired'
 where template_key = 'vollmacht.fall.de' and version = 1;
