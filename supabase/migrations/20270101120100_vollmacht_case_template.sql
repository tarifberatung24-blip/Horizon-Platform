-- Vollmacht for one case (phone consultant). Prepared only. Not applied to production.
-- Applying this file is the owner's approval of the wording below. Additive: one template row.
insert into public.vollmacht_templates (
  template_key, provider_category, language, version, legal_text, authority_scope,
  review_status, approved_by, approved_at
) values (
  'vollmacht.fall.de', 'authorities', 'de', 1,
  $text$Vollmacht für einen einzelnen Vorgang

Vollmachtgeber/in:
{{CUSTOMER_NAME}}
{{CUSTOMER_ADDRESS}}

Bevollmächtigte Person:
{{REPRESENTATIVE_NAME}}, {{REPRESENTATIVE_ORGANIZATION}}
{{REPRESENTATIVE_ADDRESS}}

Ich bevollmächtige die genannte Person, mich gegenüber {{PROVIDER_NAME}} ausschließlich in folgender Angelegenheit zu vertreten:
{{TASK_DESCRIPTION}}

Umfang: {{AUTHORITY_SCOPE}}

Nicht umfasst sind Anträge, Widersprüche, Kündigungen, Zahlungen und der Empfang von Geld. Eine Untervollmacht ist nicht gestattet.

Diese Vollmacht gilt bis zum {{EXPIRY_DATE}}. Ich kann sie jederzeit widerrufen.

Ort, Datum: {{SIGNING_DATE}}$text$,
  array['provider_information'], 'approved', 'Tarifberater24', now()
)
on conflict (template_key, version) do nothing;
