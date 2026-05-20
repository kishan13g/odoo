import { reactive, useRef } from "@web/owl2/utils";
import { Component, onWillStart, xml, toRaw } from "@odoo/owl";
import { browser } from "@web/core/browser/browser";
import { Dialog } from "@web/core/dialog/dialog";
import { localization } from "@web/core/l10n/localization";
import { rpc } from "@web/core/network/rpc";
import { user } from "@web/core/user";
import { useOwnedDialogs } from "@web/core/utils/hooks";
import { useDebounced } from "@web/core/utils/timing";
import { memoize } from "@web/core/utils/functions";
import { Record } from "@web/model/record";
import { Field } from "@web/views/fields/field";
import { makeActiveField } from "@web/model/relational_model/utils";
import { _t } from "@web/core/l10n/translation";
import { registry } from "@web/core/registry";
import { Dropdown } from "@web/core/dropdown/dropdown";
import { DropdownItem } from "@web/core/dropdown/dropdown_item";

function smoothStickyTop(stickyClass, ref) {
    let isScrolling = false;
    let oldScrollTop = 0;
    const initialScrollTop = 0;
    let lastScrollTop = 0;
    return () => {
        const el = ref.el;
        if (isScrolling || !el) {
            return;
        }
        isScrolling = true;
        browser.requestAnimationFrame(() => (isScrolling = false));

        const scrollTop = el.offsetParent.scrollTop;
        const delta = Math.round(scrollTop - oldScrollTop);

        if (scrollTop > initialScrollTop) {
            // Beneath initial position => sticky display
            el.classList.add(stickyClass);
            if (delta <= 0) {
                // Going up | not moving
                lastScrollTop = Math.min(0, lastScrollTop - delta);
            } else {
                // Going down
                lastScrollTop = Math.max(-el.offsetHeight, -el.offsetTop - delta);
            }
            el.style.top = `${lastScrollTop}px`;
        } else {
            // Above initial position => standard display
            el.classList.remove(stickyClass);
            lastScrollTop = 0;
        }
        oldScrollTop = scrollTop;
    };
}

const childrenLoopTemplate = xml`
<t t-foreach="node.childNodes" t-as="c" t-key="c_index" >
    <t t-if="c.nodeType === 1" t-call="{{ this.nodeTemplate }}">
        <t t-set="node" t-value="c" />
    </t>
    <t t-if="c.nodeType === 3" ><t t-out="c.textContent" /></t>
</t>
`;

const translateNodeTemplate = xml`
<t t-set="translateAttr" t-value="this.getTranslateAttributes(node)" />
<input t-att="translateAttr" t-att-value="this.model.getHashChange(null, translateAttr['data-oe-translation-source-sha']) ?? (node.innerHTML or node.innerText)" class="ps-1" />
`;

const attributeTemplate = xml`
<span class="o-att">
    <span class="o-att-name" t-out="attribute[0]" />=
    <t t-set="attrToNode" t-value="this.parseAttrXML(attribute[1])" />
    <t t-if="attrToNode">
        <t t-call="${translateNodeTemplate}">
            <t t-set="node" t-value="attrToNode" />
        </t>
    </t>
    <t t-else="">
        "<span class="o-att-value" t-out="attribute[1]"/>"
    </t>
</span>
`;

const nodeTemplate = xml`
<t t-set="renderMode" t-value="this._renderMode(node)" />
<li t-if="renderMode === 'nodeTemplate'" class="text-nowrap">
    <span class="text-muted">
        <span class="o-tag-name">&lt;<t t-out="node.tagName" /> </span>
        <t t-foreach="node.getAttributeNames()" t-as="attname" t-key="attname" >
            <t t-call="${attributeTemplate}">
                <t t-set="attribute" t-value="[attname, node.getAttribute(attname)]" />
            </t>
        </t>
        <span>&gt;</span>
    </span>
    <ul class="o-node-list">
        <t t-call="${childrenLoopTemplate}" />
    </ul>
</li>
<t t-elif="renderMode === 'translateNode'">
    <t t-call="${translateNodeTemplate}" />
</t>
<t t-else="">
    <t t-call="${childrenLoopTemplate}" />
</t>
`;

const LOCAL_STORAGE_PREFERRED_LANG_KEY = "web.translate.field.preferred.lang.to";
export class TranslateXml extends Component {
    static template = "web.TranslateXml";
    static props = {
        translateModel: Object,
    };

    nodeTemplate = nodeTemplate;
    childrenLoopTemplate = childrenLoopTemplate;

    setup() {
        this.onInput = useDebounced(this.onInput.bind(this), "animationFrame");
        this.root = useRef("root");
        this.langButtonsRef = useRef("langButtons");
        this.onScroll = smoothStickyTop("position-sticky", this.langButtonsRef);

        this.parseXML = memoize((value) =>
            new DOMParser().parseFromString(`<div>${value}</div>`, "application/xml")
        );
    }

    get model() {
        return this.props.translateModel;
    }

    get currentValue() {
        return this.parseXML(this.model.getValue());
    }

    computeInputWidth(value) {
        // See the stylesheet for this component
        // this will be cast as a value in `ch`
        return Math.max(value.length, 10);
    }

    onInput(ev) {
        const target = ev.target;
        if (target.hasAttribute("data-oe-translation-state")) {
            this.model.setHashChange(
                null,
                target.getAttribute("data-oe-translation-source-sha"),
                target.value
            );
            target.dataset.oeTranslationState = "translated";
            target.dataset.width = this.computeInputWidth(target.value);
        }
    }

    static translatableAttrRe = new RegExp("(<span.*>)(.*)(</span>)");
    parseAttrXML(string) {
        string = string.trim();
        if (string?.startsWith("<span data-oe-model=")) {
            const matched = string.match(this.constructor.translatableAttrRe);
            if (matched.length === 4) {
                const text = matched[2];
                const dummy = this.parseXML(matched[1] + matched[3]).firstElementChild
                    .firstElementChild;
                dummy.innerText = text;
                return dummy;
            }
        }
    }

    getTranslateAttributes(node) {
        const obj = Object.fromEntries(
            node.getAttributeNames().map((attName) => [attName, node.getAttribute(attName)])
        );
        obj["data-width"] = this.computeInputWidth(node.innerHTML || node.innerText);
        return obj;
    }

    _renderMode(node) {
        if (node.getAttribute("data-oe-translation-state")) {
            if (!node.querySelector("[data-oe-translation-state]")) {
                return "translateNode";
            } else {
                return null;
            }
        }
        return "nodeTemplate";
    }
}

class TranslateText extends Component {
    static template = "web.TranslateText";
    static components = { Dropdown, DropdownItem };
    static props = {
        translateModel: Object,
    };

    get model() {
        return this.props.translateModel;
    }

    get inputTag() {
        return (this.model.fieldType ?? "text") === "text" ? "textarea" : "input";
    }

    onChange(ev) {
        const target = ev.target;
        const lang = target.id;
        const value = target.value;
        this.model.setValue(lang, value);
    }
}

class TranslateHTML extends TranslateText {
    static template = "web.TranslateHTML";
    static components = { ...TranslateText.components, Record, Field };
    static props = {
        ...TranslateText.props,
        fieldComponentClass: { optional: true, type: Function },
        fieldComponentProps: { optional: true, type: Object },
        getFakeRecordInfos: { optional: true, type: Function },
    };

    get fakeRecordProps() {
        const { fields, activeFields, values, currentField } =
            this.props.getFakeRecordInfos?.() ?? {
                fields: {},
                activeFields: {},
                values: {},
                currentField: { type: "html" },
            };
        for (const lang in this.model.languages) {
            fields[lang] = { ...currentField, translate: false, name: lang };
            activeFields[lang] = makeActiveField();
            values[lang] = this.model.getValue(lang);
        }

        return {
            fields,
            resModel: "dummy",
            resId: 1,
            mode: "edit",
            activeFields,
            hooks: {
                onRecordChanged: (record, changes) => {
                    for (const [fname, value] of Object.entries(changes)) {
                        this.model.setValue(fname, value);
                    }
                },
            },
            values,
        };
    }

    get fieldComponentClass() {
        return this.props.fieldComponentClass || registry.category("fields").get("html")?.component;
    }
    get fieldComponentProps() {
        return {
            ...this.props.fieldComponentProps,
            ...this.defaultComponentProps(this.fieldComponentClass),
        };
    }

    defaultComponentProps(Component) {
        const defaults = { codeview: true };
        if (!Component.props) {
            return defaults;
        }
        const props = {};
        for (const p in defaults) {
            if (p in Component.props) {
                props[p] = defaults[p];
            }
        }
        return props;
    }
}

class TranslateCp extends Component {
    static template = "web.TranslateCp";
    static components = {
        TranslateText,
        TranslateHTML,
        TranslateXml,
        Dialog,
    };
    static props = {
        translateModel: Object,
        title: { optional: true, type: String },
        close: { optional: true, type: Function },
        fieldComponentClass: { optional: true, type: Function },
        fieldComponentProps: { optional: true, type: Object },
        getFakeRecordInfos: { optional: true, type: Function },
    };

    get dialogTitle() {
        return this.props.title ?? this.model.getTitle() ?? _t("Translate");
    }

    get dialogSize() {
        return ["html", "xml"].includes(this.model.translateMode) ? "xl" : "md";
    }

    get model() {
        return this.props.translateModel;
    }

    setup() {
        this.model.onSave = () => {
            this.props.close?.();
        };
        onWillStart(() => this.model.load({ lang: this.model.currentLang }));
    }
}

const RelationalRecordShape = (optional = null, shape = {}) => ({
    optional: optional ?? true,
    shape: {
        activeFields: Object,
        fields: Object,
        evalContext: Object,
        ...shape,
    },
});

export class TranslationButton extends Component {
    static template = "web.TranslationButton";
    static props = {
        fieldName: String,
        record: RelationalRecordShape(false, {
            resModel: String,
            resId: Number,
            "*": true,
        }),
        fieldComponentClass: { type: Function, optional: true },
        fieldComponentProps: { type: Object, optional: true },
    };

    setup() {
        this.addDialog = useOwnedDialogs();
    }

    getFakeRecordInfos() {
        const record = this.props.record;
        const fields = {};
        const activeFields = {};
        const values = {};
        for (const fname in record.fields) {
            const f = record.fields[fname];
            if (!["one2many", "many2many", "many2one"].includes(f.type)) {
                fields[fname] = f;
                activeFields[fname] = record.activeFields[fname];
                values[fname] = record.evalContext[fname];
            }
        }
        return {
            fields,
            activeFields,
            values,
            currentField: fields[this.props.fieldName],
        };
    }

    get resId() {
        return this.props.record.resId;
    }

    get resModel() {
        return this.props.record.resModel;
    }

    get isMultiLang() {
        return localization.multiLang;
    }
    get lang() {
        return new Intl.Locale(user.lang).language.toUpperCase();
    }
    async onClick() {
        const fieldName = this.props.fieldName;
        const model = reactive(
            new TranslateModel({
                field: this.props.record.fields[fieldName],
                resId: this.resId,
                resModel: this.resModel,
            })
        );
        this.addDialog(
            TranslateCp,
            {
                translateModel: model,
                title: _t("Translate %s", this.props.record.fields[fieldName].string ?? fieldName),
                getFakeRecordInfos: this.getFakeRecordInfos.bind(this),
                fieldComponentClass: this.props.fieldComponentClass,
                fieldComponentProps: this.props.fieldComponentProps,
            },
            {
                onClose: () => {
                    this.props.record.model.load();
                },
            }
        );
    }
}

class TranslateModel {
    constructor({ field, resModel, resId } = {}) {
        this.field = field;
        this.resModel = resModel;
        this.resId = resId;
        this.userLang = user.context.lang;
        this.baseLang = null;
        this.currentLang = this._getUserLanguages()[0];
        this.translateMode = null;
        this.languages = {};

        this.values = {};
        this._changes = {};
        this._hashChanges = {};
        this.onSave = null;
        this.renderKey = 0;
    }

    get fieldType() {
        return this.field.type;
    }

    async load(params = {}) {
        const data = await this._load(params);
        this._selfUpdate(data);
    }

    _load({ lang }) {
        return rpc("/web/translations/get_translation_for_field", {
            res_id: this.resId,
            res_model: this.resModel,
            field_name: this.field.name,
            target_lang: lang,
        });
    }

    _selfUpdate(data = {}) {
        const { languages, type, values } = data;

        Object.assign(this, {
            languages: languages ?? this.languages,
            translateMode: type ?? this.translateMode,
        });
        Object.assign(this.values, values ?? {});

        this.baseLang = Object.values(this.languages).find((l) => l.is_base).code;
        if (!(this.currentLang in this.values) || this.userLang === this.baseLang) {
            for (const lang in values) {
                if (lang !== this.baseLang) {
                    this.currentLang = lang;
                    break;
                }
            }
        }
    }

    async save(params = {}) {
        const changes =
            params.changes ?? this.translateMode === "xml"
                ? toRaw({ ...this._hashChanges })
                : toRaw({ ...this._changes });
        const data = await this._save({ changes, ...params });
        this._selfUpdate(data);
        this.onSave?.();
    }

    _save({ changes, lang }) {
        return rpc("/web/translations/save_translation_for_field", {
            res_model: this.resModel,
            res_id: this.resId,
            field_name: this.field.name,
            changes,
            target_lang: lang,
        });
    }

    async resetToLang({ lang }) {
        const data = await rpc("/web/translations/reset_translation_for_field", {
            res_model: this.resModel,
            res_id: this.resId,
            field_name: this.field.name,
            value: this.translateMode !== "xml" ? this.getValue(lang) : null,
            target_lang: lang,
        });
        this._changes = {};
        this._hashChanges = {};
        this._selfUpdate(data);
        this.renderKey++;
    }

    getValue(lang = null) {
        lang ??= this.currentLang;
        return this._changes[lang] ?? this.values[lang];
    }

    setValue(lang, value) {
        this._changes[lang] = value;
    }

    getLang(lang = null) {
        lang ??= this.currentLang;
        return this.languages[lang];
    }

    getHashChange(lang = null, hash = null) {
        lang ??= this.currentLang;
        return this._hashChanges[lang]?.[hash];
    }

    setHashChange(lang = null, hash = null, value) {
        lang ??= this.currentLang;
        this._hashChanges[lang] ??= {};
        this._hashChanges[lang][hash] = value;
    }

    get canSave() {
        if (this.translateMode === "xml") {
            return Object.keys(this._hashChanges).length;
        }
        return Object.keys(this._changes).length;
    }

    async changeLang(lang) {
        if (this.getValue(lang) === undefined) {
            this.values[lang] = "";
            await this.load({ lang });
        }
        browser.localStorage.setItem(LOCAL_STORAGE_PREFERRED_LANG_KEY, lang);
        this.currentLang = lang;
    }

    getTitle() {}

    _getUserLanguages() {
        return [
            browser.localStorage.getItem(LOCAL_STORAGE_PREFERRED_LANG_KEY),
            this.userLang,
        ].filter(Boolean);
    }
}
