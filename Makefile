OUT      := push_swap_visualizer.html
HTML     := index.html
CSS      := css/style.css
TMP_JS   := .bundle.tmp.js

JS_FILES := \
	js/constants.js \
	js/validator.js \
	js/adapters.js \
	js/engine.js \
	js/renderer.js \
	js/main.js

.PHONY: all build test open clean

all: $(OUT)

build: $(OUT)

$(OUT): $(HTML) $(CSS) $(JS_FILES)
	@rm -f $(TMP_JS)
	@for f in $(JS_FILES); do \
		printf "/* ===== %s ===== */\n" "$$f" >> $(TMP_JS); \
		cat "$$f" >> $(TMP_JS); \
		printf "\n" >> $(TMP_JS); \
	done
	@awk -v css="$(CSS)" -v js="$(TMP_JS)" ' \
		BEGIN { \
			while ((getline line < css) > 0) { css_buf = css_buf line "\n" } \
			close(css); \
			while ((getline line < js) > 0) { \
				gsub(/<\/script>/, "<\\/script>", line); \
				js_buf = js_buf line "\n" \
			} \
			close(js); \
		} \
		/<link[^>]*href="\.\/css\/style\.css"[^>]*>/ { \
			printf "<style>\n%s</style>\n", css_buf; \
			next; \
		} \
		/<script[^>]*src="\.\/js\/main\.js"[^>]*><\/script>/ { \
			printf "<script>\n%s</script>\n", js_buf; \
			next; \
		} \
		/<script[^>]*src="\.\/js\/[^"]+"[^>]*><\/script>/ { \
			next; \
		} \
		{ print } \
	' $(HTML) > $(OUT)
	@rm -f $(TMP_JS)
	@printf "Built %s (%s bytes)\n" "$(OUT)" "$$(wc -c < $(OUT))"

test:
	node --test tests/*.test.js

open: $(OUT)
	@if command -v xdg-open >/dev/null 2>&1; then \
		xdg-open $(OUT); \
	else \
		open $(OUT); \
	fi

clean:
	rm -f $(OUT) $(TMP_JS)

