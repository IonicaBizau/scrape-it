"use strict"

const req = require("cheerio-req")
const scrapeHTMLCore = require("scrape-it-core")
const cheerio = require("cheerio")

// Selector used internally to refer to the current element
const SELF = "\u0000scrape-it-self\u0000"

const isEmptyValue = v => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0)

/*!
 * Creates a `$` function which scopes the top-level selectors to the
 * provided element and resolves the internal `SELF` selector to the
 * current element.
 */
const scoped$ = ($, $scope) => (selector, context) => {
    if (selector === SELF) {
        return context === undefined ? ($scope || $.root()) : context
    }
    return $(selector, context === undefined ? $scope : context)
}

/*!
 * Transforms the fields having the `or` option into fields using a `how`
 * function which returns the value of the first alternative that is not empty.
 */
const handleOr = (opts, $) => {
    if (!opts || typeof opts !== "object") {
        return opts
    }
    const result = {}
    Object.keys(opts).forEach(name => {
        let field = opts[name]
        if (!field || typeof field !== "object") {
            result[name] = field
            return
        }

        field = Object.assign({}, field)
        if (field.data) {
            field.data = handleOr(field.data, $)
        }

        if (Array.isArray(field.or)) {
            const alternatives = field.or.map(alt => {
                if (typeof alt === "string") {
                    alt = { selector: alt }
                }
                alt = Object.assign({}, alt)
                alt.selector = alt.selector || SELF
                return alt
            })
            delete field.or
            delete field.attr
            delete field.texteq
            field.selector = field.selector || SELF
            field.trimValue = false
            field.how = $elm => {
                let value = ""
                for (let i = 0; i < alternatives.length; ++i) {
                    value = scrapeHTMLCore(scoped$($, $elm), handleOr({ value: alternatives[i] }, $)).value
                    if (!isEmptyValue(value)) {
                        break
                    }
                }
                return value
            }
        }

        result[name] = field
    })
    return result
}

/**
 * scrapeIt
 * A scraping module for humans.
 *
 * @name scrapeIt
 * @function
 * @param {String|Object} url The page url or request options.
 * @param {Object} opts The options passed to `scrapeHTML` method.
 * @param {Function} cb The callback function.
 * @return {Promise} A promise object resolving with:
 *
 *   - `data` (Object): The scraped data.
 *   - `$` (Function): The Cheeerio function. This may be handy to do some other manipulation on the DOM, if needed.
 *   - `response` (Object): The response object.
 *   - `body` (String): The raw body as a string.
 *
 */
async function scrapeIt (url, opts) {
    const res = await req(url)
    let scrapedData = scrapeIt.scrapeHTML(res.$, opts)
    return Object.assign(res, {
        data: scrapedData,
        body: res.data
    })
}

/**
 * scrapeIt.scrapeHTML
 * Scrapes the data in the provided element.
 *
 * For the format of the selector, please refer to the [Selectors section of the Cheerio library](https://github.com/cheeriojs/cheerio#-selector-context-root-)
 *
 * @name scrapeIt.scrapeHTML
 * @function
 * @param {Cheerio} $ The input element.
 * @param {Object} opts An object containing the scraping information.
 *
 *   If you want to scrape a list, you have to use the `listItem` selector:
 *
 *    - `listItem` (String): The list item selector.
 *    - `data` (Object): The fields to include in the list objects:
 *       - `<fieldName>` (Object|String): The selector or an object containing:
 *          - `selector` (String): The selector.
 *          - `convert` (Function): An optional function to change the value.
 *          - `how` (Function|String): A function or function name to access the
 *            value.
 *          - `attr` (String): If provided, the value will be taken based on
 *            the attribute name.
 *          - `trimValue` (Boolean): If `false`, the value will *not* be trimmed
 *            (default: `true`).
 *          - `closest` (String): If provided, returns the first ancestor of
 *            the given element.
 *          - `eq` (Number): If provided, it will select the *nth* element.
 *          - `texteq` (Number): If provided, it will select the *nth* direct text child.
 *            Deep text child selection is not possible yet.
 *            Overwrites the `how` key.
 *          - `listItem` (Object): An object, keeping the recursive schema of
 *            the `listItem` object. This can be used to create nested lists.
 *          - `or` (Array): A list of alternative field options (objects or
 *            selectors), relative to the selected element. The value of the
 *            first alternative returning a non-empty value is used.
 *
 *   **Example**:
 *   ```js
 *   {
 *      articles: {
 *          listItem: ".article"
 *        , data: {
 *              createdAt: {
 *                  selector: ".date"
 *                , convert: x => new Date(x)
 *              }
 *            , title: "a.article-title"
 *            , tags: {
 *                  listItem: ".tags > span"
 *              }
 *            , content: {
 *                  selector: ".article-content"
 *                , how: "html"
 *              }
 *            , traverseOtherNode: {
 *                  selector: ".upperNode"
 *                , closest: "div"
 *                , convert: x => x.length
 *              }
 *            , url: {
 *                  or: [
 *                      { attr: "href" }
 *                    , { selector: "a", attr: "href" }
 *                  ]
 *              }
 *          }
 *      }
 *   }
 *   ```
 *
 *   If you want to collect specific data from the page, just use the same
 *   schema used for the `data` field.
 *
 *   **Example**:
 *   ```js
 *   {
 *        title: ".header h1"
 *      , desc: ".header h2"
 *      , avatar: {
 *            selector: ".header img"
 *          , attr: "src"
 *        }
 *   }
 *   ```
 *
 * @returns {Object} The scraped data.
 */
scrapeIt.scrapeHTML = ($, opts) => {
    if (typeof $ === "string") {
        $ = cheerio.load($)
    }
    const $$ = scoped$($)
    return scrapeHTMLCore($$, handleOr(opts, $))
}

module.exports = scrapeIt
