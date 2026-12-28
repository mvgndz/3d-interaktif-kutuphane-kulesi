-- Danışman, kitap açıklamalarında Türkçe kök eşleşmesi arar.
CREATE INDEX "Book_description_tr_idx" ON "Book" USING GIN (to_tsvector('turkish', "description"));
