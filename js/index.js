/*!
* input type="checkbox" - для множественного выбора, input type="radio" - для одиночного
* data-close-selection="true || false" - закрыть после выбора  ( необязательный атрибут, по умолчанию false )
* data-show-value="true || false" - показывать выбранные значения ( необязательный атрибут, по умолчанию true )
*/
var Select = class Select {
	constructor(select) {
		this.options = {};
		this.select = select;
		this.arrSelectedValue = [];
		this._onButtonClick = this._toggleOptions.bind(this);
		this._onDocumentClick = this._handleClickOutside.bind(this);
		this._onInputChange = this._addValue.bind(this);
	}
	_init() {
		this.selectContainer = this.select;
		this._getElements();
		this._getOptions();
		this._populateOptions();
		this.button.addEventListener("click", this._onButtonClick);
		document.addEventListener("click", this._onDocumentClick);
	}
	_destroy() {
		if (!this.button || !this.selectContainer) return;
		this.button.removeEventListener("click", this._onButtonClick);
		document.removeEventListener("click", this._onDocumentClick);
		this.inputAll.forEach((input) => {
			input.removeEventListener("change", this._onInputChange);
		});
		this.arrSelectedValue = [];
		this.selectContainer.classList.remove("_show");
	}
	_getElements() {
		this.selectedValue = this.selectContainer.querySelector("[data-select-value]");
		this.optionsContainer = this.selectContainer.querySelector("[data-select-options]");
		this.button = this.selectContainer.querySelector("[data-select-btn]");
		this.inputAll = this.selectContainer.querySelectorAll("[data-select-option]");
		this.placeholder = this.selectedValue.dataset.selectPlaceholder;
	}
	_getOptions() {
		this.options = {
			closeAfterSelection: this.selectContainer.dataset.closeSelection ? JSON.parse(this.selectContainer.dataset.closeSelection) : false,
			showSelectedValue: this.selectContainer.dataset.showValue ? JSON.parse(this.selectContainer.dataset.showValue) : true
		};
	}
	_populateOptions() {
		if (this.inputAll.length <= 0) {
			this.selectedValue.textContent = this.placeholder ? this.placeholder : "пустой селект!";
			return;
		}
		this.arrSelectedValue = [];
		this.inputAll.forEach((input) => {
			const value = input.dataset.selectOption;
			if (input.checked) this.arrSelectedValue.push(value);
			input.addEventListener("change", this._onInputChange);
		});
		this._selectOption();
	}
	_toggleOptions() {
		this.selectContainer.classList.toggle("_show");
	}
	_addValue() {
		this.arrSelectedValue = [];
		this.inputAll.forEach((input) => {
			const value = input.dataset.selectOption;
			if (input.checked) this.arrSelectedValue.push(value);
		});
		this._selectOption();
	}
	_selectOption() {
		if (this.arrSelectedValue.length === 0) {
			this.selectedValue.textContent = this.placeholder ? this.placeholder : "Выберите";
			this.selectedValue.classList.remove("_selected");
			return;
		}
		if (this.options.showSelectedValue) {
			this.selectedValue.textContent = this.arrSelectedValue.join(", ");
			this.selectedValue.title = this.selectedValue.textContent;
		} else {
			this.selectedValue.textContent = this.placeholder ? this.placeholder : "Выберите";
			this.selectedValue.title = this.selectedValue.textContent;
		}
		this.button.classList.add("_selected");
		this.options.closeAfterSelection && this.selectContainer.classList.remove("_show");
	}
	_handleClickOutside(event) {
		if (!this.selectContainer.contains(event.target)) this.selectContainer.classList.remove("_show");
	}
	static initAll(target = "[data-select]") {
		document.querySelectorAll(target).forEach((selectElement) => {
			if (selectElement._selectInstance) selectElement._selectInstance._destroy();
			const instance = new Select(selectElement);
			instance._init();
			selectElement._selectInstance = instance;
		});
	}
};
var Accordion = class {
	constructor(accordion, settings = {}) {
		this.accordion = typeof accordion === "string" ? document.querySelector(accordion) : accordion;
		if (!this.accordion) return;
		this.settings = {
			btn: settings.btn || "[data-acc-trigger]",
			panel: settings.panel || "[data-acc-panel]",
			box: settings.box || "[data-acc-box]",
			onlyOnePanel: this.accordion.dataset.onlyOnePanel === "true",
			showPanel: this.accordion.dataset.showPanel ? parseInt(this.accordion.dataset.showPanel, 10) - 1 : null
		};
		if (this.accordion._accordionHandler) this.accordion.removeEventListener("click", this.accordion._accordionHandler);
		this.accordion._accordionHandler = this._handleClick.bind(this);
		this.accordion.addEventListener("click", this.accordion._accordionHandler);
		this._getElements();
		this._initPanel();
	}
	_getElements() {
		this.btns = Array.from(this.accordion.querySelectorAll(this.settings.btn));
		this.panels = Array.from(this.accordion.querySelectorAll(this.settings.panel));
		this.boxes = Array.from(this.accordion.querySelectorAll(this.settings.box));
	}
	_handleClick(e) {
		const trigger = e.target.closest(this.settings.btn);
		if (!trigger) return;
		const index = this.btns.indexOf(trigger);
		if (index === -1) return;
		this._togglePanel(index);
	}
	_togglePanel(index) {
		const isPanelOpen = this.panels[index].style.maxHeight;
		this.boxes[index];
		if (isPanelOpen) {
			this._closePanel(index);
			return;
		}
		if (this.settings.onlyOnePanel) this._closeAll();
		this._openPanel(index);
	}
	_openPanel(index) {
		const panel = this.panels[index];
		const btn = this.btns[index];
		const box = this.boxes[index];
		panel.style.maxHeight = panel.scrollHeight + "px";
		btn.classList.add("active");
		if (box) box.classList.add("active");
	}
	_closePanel(index) {
		const panel = this.panels[index];
		const btn = this.btns[index];
		const box = this.boxes[index];
		panel.style.maxHeight = null;
		btn.classList.remove("active");
		if (box) box.classList.remove("active");
	}
	_closeAll() {
		this.panels.forEach((panel, i) => {
			panel.style.maxHeight = null;
			this.btns[i].classList.remove("active");
			if (this.boxes[i]) this.boxes[i].classList.remove("active");
		});
	}
	_initPanel() {
		if (this.settings.showPanel !== null && this.settings.showPanel >= 0) this._openPanel(this.settings.showPanel);
	}
};
var venoboxExports = requireVenobox();
var VenoBox = /*@__PURE__*/ getDefaultExportFromCjs(venoboxExports);
var vboxOptions = {
	overlayColor: "#00000066",
	bgcolor: null,
	spinner: "grid",
	onContentLoadedEvent: new Event("vBoxContentLoaded", { bubbles: true }),
	onContentLoaded: (newcontent) => {
		document.dispatchEvent(vboxOptions.onContentLoadedEvent);
		let scripts = [];
		let startText = newcontent;
		function getScript() {
			let newArr = startText.split("<script>");
			if (newArr[1]) {
				let scriptSplit = newArr[1].split("<\/script>");
				scripts.push(scriptSplit[0]);
				startText = [
					newArr[0],
					scriptSplit[1],
					...newArr.slice(2, newArr[length - 1]).map((el) => "<script>" + el)
				].join("");
				getScript();
			}
		}
		getScript();
		let body = document.querySelector("body");
		if (scripts.length) scripts.forEach((script) => {
			let newScript = document.createElement("script");
			newScript.setAttribute("data-v-script", "");
			newScript.textContent = script;
			body.appendChild(newScript);
		});
	},
	onPreOpen: () => {
		deleteScript();
		vBox.isOpen = true;
	},
	onPreClose: () => {
		vBox.isOpen = false;
		deleteScript();
	}
};
var vBox = new VenoBox(vboxOptions);
window.vBox = vBox;
window.openVBox = openVBox;
function openVBox(src, vbtype) {
	const link = document.createElement("a");
	link.href = src;
	link.setAttribute("data-vbtype", vbtype ? vbtype : "ajax");
	link.settings = vBox.settings;
	vBox.close();
	setTimeout(() => {
		vBox.open(link);
	}, 500);
}
function deleteScript() {
	document.querySelectorAll("script[data-v-script]").forEach((el) => el.remove());
}
function vBoxHandler(e, target) {
	const closePopup = target.closest("[data-vclose]");
	const vBoxLink = target.closest("[data-vbox]");
	if (vBoxLink) {
		let href = vBoxLink.getAttribute("data-href");
		if (!href) href = vBoxLink.getAttribute("href");
		if (href) {
			e.preventDefault();
			if (!vBoxLink.settings) vBoxLink.settings = vBox.settings;
			vBox.close();
			setTimeout(() => {
				vBox.open(vBoxLink);
			}, 100);
		}
	}
	if (closePopup) vBox.close();
}
var Header = {
	el: null,
	startScrollFixed: 600,
	_show() {
		this.el?.classList.add("fixed");
	},
	_hide() {
		this.el?.classList.remove("fixed");
	},
	_func() {
		const scrollY = window.scrollY || document.documentElement.scrollTop;
		scrollY >= this.startScrollFixed ? this._show() : this._hide();
		scrollY >= 100 ? this.el?.classList.add("_reset") : this.el?.classList.remove("_reset");
	},
	addEventListener() {
		this.el = document.querySelector(".js-header-scroll");
		window.addEventListener("scroll", () => {
			this._func();
		});
		this._func();
	}
};
function initMenu() {
	const burger = document.querySelector("[data-open-menu]");
	const menuWrap = document.querySelector(".menu-wrap");
	const closeAll = document.querySelectorAll("[data-close-menu]");
	const menuGroup = document.querySelector(".menu");
	const header = document.querySelector(".header");
	if (burger && menuWrap) {
		burger.addEventListener("click", (ev) => {
			burger.classList.toggle("_active");
			menuWrap.classList.toggle("_active");
			menuWrap.style.top = `${header.offsetHeight}px`;
			ev.stopPropagation();
			if (menuWrap.classList.contains("_active")) {
				disableScroll();
				document.addEventListener("click", closeMenuOnOutsideClick);
			} else closeMenu();
		});
		if (closeAll.length) closeAll.forEach((close) => {
			close.addEventListener("click", (ev) => {
				closeMenu();
			});
		});
		function closeMenu() {
			burger.classList.remove("_active");
			menuWrap.classList.remove("_active");
			enableScroll();
			document.removeEventListener("click", closeMenuOnOutsideClick);
		}
		function closeMenuOnOutsideClick(event) {
			if (menuWrap.classList.contains("_active") && !menuGroup.contains(event.target)) closeMenu();
		}
	}
}
function disableScroll() {
	const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
	const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;
	document.documentElement.scrollLeft;
	document.documentElement.style.setProperty("scroll-behavior", "hidden");
	document.documentElement.classList.add("scroll-lock");
	window.onscroll = function() {
		window.scrollTo(scrollLeft, scrollTop);
	};
}
function enableScroll() {
	document.documentElement.style.setProperty("scroll-behavior", null);
	document.documentElement.classList.remove("scroll-lock");
	window.onscroll = function() {};
}
var documentClickHandler = null;
function initDropDown() {
	const dropDownAll = document.querySelectorAll("[data-dropdown]");
	if (!dropDownAll.length) return;
	if (documentClickHandler) document.removeEventListener("click", documentClickHandler);
	dropDownAll.forEach((dropDown) => {
		const dropDownBtn = dropDown.querySelector("[data-dropdown-trigger]");
		const dropDownClose = dropDown.querySelectorAll("[data-dropdown-close]");
		if (dropDownBtn) dropDownBtn.removeEventListener("click", dropDownBtn._dropDownClickHandler);
		dropDownClose.forEach((closeBtn) => {
			closeBtn.removeEventListener("click", closeBtn._dropDownCloseHandler);
		});
		if (dropDownBtn) {
			dropDownBtn._dropDownClickHandler = () => {
				if (!dropDown.classList.contains("_open")) {
					closeAllDropdowns();
					open(dropDown);
				} else {
					closeAllDropdowns();
					close(dropDown);
				}
			};
			dropDownBtn.addEventListener("click", dropDownBtn._dropDownClickHandler);
		}
		dropDownClose.forEach((dropDownClose) => {
			dropDownClose._dropDownCloseHandler = () => {
				close(dropDown);
			};
			dropDownClose.addEventListener("click", dropDownClose._dropDownCloseHandler);
		});
	});
	documentClickHandler = handleOutsideClick;
	document.addEventListener("click", documentClickHandler);
	function open(dropDown) {
		if (!dropDown) return;
		dropDown.classList.add("_open");
	}
	function handleOutsideClick(e) {
		if (!e.target.closest("[data-dropdown]._open")) closeAllDropdowns();
	}
	function close(dropDown) {
		if (!dropDown) return;
		dropDown.classList.remove("_open");
	}
	function closeAllDropdowns() {
		document.querySelectorAll("[data-dropdown]._open").forEach((dropDown) => close(dropDown));
	}
}
function initStore() {
	const v2 = document.querySelector(".v2");
	const stores = document.querySelectorAll("[data-store-id]");
	const storesContainer = document.querySelector(".stores");
	if (!stores.length) return;
	let previewSwiper;
	let observer;
	function initSliderStore() {
		previewSwiper = new Swiper(".previewSwiper", {
			spaceBetween: 20,
			allowTouchMove: false,
			autoHeight: true,
			effect: "fade",
			on: {
				autoplayTimeLeft(s, time, progress) {
					const activeSlide = stores[s.activeIndex];
					activeSlide.classList.add("_active");
					const progressLine = activeSlide?.querySelector(".progress-container__line");
					if (progressLine) progressLine.style.width = `${(1 - progress) * 100}%`;
				},
				slideChangeTransitionStart(s) {
					stores.forEach((slide) => {
						slide.classList.remove("_active");
						const progressLine = slide.querySelector(".progress-container__line");
						if (progressLine) progressLine.style.width = "0";
					});
				}
			},
			autoplay: {
				delay: v2 ? 5e3 : 1e4,
				disableOnInteraction: false,
				stopOnLastSlide: false
			}
		});
	}
	initSliderStore();
	function handleIntersection(entries) {
		entries.forEach((entry) => {
			if (entry.isIntersecting) previewSwiper.autoplay.start();
			else if (previewSwiper) previewSwiper.autoplay.stop();
		});
	}
	observer = new IntersectionObserver(handleIntersection, {
		root: null,
		rootMargin: "0px",
		threshold: .1
	});
	observer.observe(storesContainer);
	stores.forEach((store, index) => {
		store.getAttribute("data-store-id");
		store.addEventListener("mouseenter", () => {
			previewSwiper.slideTo(index, 300);
		});
		store.addEventListener("click", () => {
			previewSwiper.slideTo(index, 300);
		});
	});
}
function initMarqueWelcome() {
	const track = document.querySelector(".welcome-track");
	if (!track) return;
	const images = track.querySelectorAll("img");
	track.querySelectorAll(".welcome-item").forEach((item) => {
		const play = item.querySelector(".js-item-play");
		const video = item.querySelector(".js-item-video");
		item.addEventListener("mouseout", (ev) => {
			if (ev.target === item) {
				video.style.display = "none";
				video.pause();
				play.style.display = "flex";
			}
		});
		item.addEventListener("touchend", (ev) => {
			if (ev.target === item) {
				video.style.display = "none";
				video.pause();
				play.style.display = "flex";
			}
		});
		play.addEventListener("click", () => {
			if (!video.paused) {
				video.pause();
				video.style.display = "none";
			} else {
				video.style.display = "block";
				setTimeout(() => {
					video.play().catch((error) => {
						console.error("Не удалось запустить видео:", error);
					});
				}, 300);
				play.style.display = "none";
			}
		});
	});
	const waitForImages = () => {
		const promises = Array.from(images).map((img) => {
			return new Promise((resolve) => {
				if (img.complete && img.naturalHeight !== 0) {
					resolve();
					return;
				}
				const onLoad = () => {
					img.removeEventListener("load", onLoad);
					img.removeEventListener("error", onError);
					resolve();
				};
				const onError = () => {
					img.removeEventListener("load", onLoad);
					img.removeEventListener("error", onError);
					resolve();
				};
				img.addEventListener("load", onLoad, { once: true });
				img.addEventListener("error", onError, { once: true });
			});
		});
		return Promise.all(promises);
	};
	const initSlider = () => {
		track.classList.add("completed");
		const getOneSetWidth = () => {
			const items = track.querySelectorAll(".welcome-item");
			let width = 0;
			for (let i = 0; i < items.length / 2; i++) width += items[i].offsetWidth + 8;
			return width;
		};
		const oneSetWidth = getOneSetWidth();
		let translate = 0;
		let isDragging = false;
		let isHovering = false;
		let velocity = 0;
		const friction = .9;
		const targetAutoSpeed = .8;
		let currentAutoSpeed = targetAutoSpeed;
		let lastX = 0;
		let lastTime = 0;
		const animate = () => {
			if (isDragging) velocity = 0;
			else if (Math.abs(velocity) > .1) {
				translate += velocity;
				velocity *= friction;
				currentAutoSpeed = 0;
			} else if (!isHovering) {
				if (currentAutoSpeed < targetAutoSpeed) currentAutoSpeed += .05;
				translate -= currentAutoSpeed;
			} else currentAutoSpeed = 0;
			if (translate <= -oneSetWidth) translate += oneSetWidth;
			else if (translate > 0) translate -= oneSetWidth;
			track.style.transform = `translateX(${translate}px)`;
			requestAnimationFrame(animate);
		};
		requestAnimationFrame(animate);
		let startX = 0;
		let startTranslate = 0;
		const onStart = (e) => {
			isDragging = true;
			const pageX = e.pageX || e.touches[0].pageX;
			startX = pageX;
			lastX = pageX;
			lastTime = Date.now();
			startTranslate = translate;
			track.style.cursor = "grabbing";
		};
		const onMove = (e) => {
			if (!isDragging) return;
			const pageX = e.pageX || (e.touches && e.touches[0] ? e.touches[0].pageX : lastX);
			const diff = pageX - startX;
			translate = startTranslate + diff;
			const now = Date.now();
			const elapsed = now - lastTime;
			if (elapsed > 0) {
				velocity = (pageX - lastX) / elapsed * 16;
				lastX = pageX;
				lastTime = now;
			}
			if (translate <= -oneSetWidth) {
				translate += oneSetWidth;
				startTranslate += oneSetWidth;
			} else if (translate > 0) {
				translate -= oneSetWidth;
				startTranslate -= oneSetWidth;
			}
			track.style.transform = `translateX(${translate}px)`;
		};
		const onEnd = () => {
			if (!isDragging) return;
			isDragging = false;
			track.style.cursor = "grab";
			if (Date.now() - lastTime > 100) velocity = 0;
			const maxVelocity = 25;
			if (velocity > maxVelocity) velocity = maxVelocity;
			if (velocity < -25) velocity = -25;
		};
		const onMouseEnter = () => {
			isHovering = true;
			track.style.cursor = "grab";
		};
		const onMouseLeave = () => {
			isHovering = false;
		};
		track.addEventListener("mousedown", onStart);
		window.addEventListener("mousemove", onMove);
		window.addEventListener("mouseup", onEnd);
		track.addEventListener("touchstart", onStart, { passive: true });
		window.addEventListener("touchmove", onMove, { passive: true });
		window.addEventListener("touchend", onEnd);
		track.addEventListener("mouseenter", onMouseEnter);
		track.addEventListener("mouseleave", onMouseLeave);
	};
	waitForImages().then(() => {
		setTimeout(initSlider, 50);
	});
}
function initCase() {
	let allCases = document.querySelectorAll("[data-case-card]");
	let observer = new IntersectionObserver(handleIntersection, {
		root: null,
		rootMargin: "0px",
		threshold: 1
	});
	if (allCases.length) allCases.forEach((caseEl) => {
		caseEl.onmouseenter = (e) => {
			e.target;
			caseCardPlayHandler(caseEl, true);
		};
		caseEl.onmouseleave = (e) => {
			e.target;
			caseCardPlayHandler(caseEl, false);
		};
		if (window.innerWidth < 600) observer.observe(caseEl);
	});
	function handleIntersection(entries) {
		entries.forEach((entry) => {
			if (entry.isIntersecting) {
				if (!entry.target.classList.contains("completed")) {
					caseCardPlayHandler(entry.target, true);
					entry.target.classList.add("completed");
				}
			}
		});
	}
	function caseCardPlayHandler(target, isEnter) {
		const video = target.querySelector("video");
		if (video) {
			video.load();
			const isPlaying = video.currentTime > 0 && !video.paused && !video.ended && video.readyState > video.HAVE_CURRENT_DATA;
			if (isEnter && !isPlaying) {
				target.classList.add("_play");
				video.currentTime = 0;
				video.play();
			} else if (!isEnter) {
				target.classList.remove("_play");
				if (isPlaying) {
					video.pause();
					video.currentTime = 0;
				}
			}
		}
	}
}
var activeTriggers = [];
function initFacts() {
	const header = document.querySelector("header");
	const headerHeight = header ? header.getBoundingClientRect().height : 0;
	const facts = document.querySelectorAll(".fact-item");
	const factsWrap = document.querySelector(".facts__wrap");
	const factsSection = document.querySelector(".facts");
	if (!facts.length || !factsWrap || !factsSection) return;
	if (window.innerWidth > 600) {
		activeTriggers.forEach((trigger) => trigger.kill());
		activeTriggers = [];
		gsap.killTweensOf([factsWrap, facts]);
		gsap.set([
			factsWrap,
			factsSection,
			facts
		], { clearProps: "all" });
		let maxCardHeight = 0;
		facts.forEach((card) => {
			const cardHeight = card.getBoundingClientRect().height;
			if (cardHeight > maxCardHeight) maxCardHeight = cardHeight;
		});
		gsap.set([factsWrap, factsSection], {
			height: maxCardHeight + 100,
			position: "relative",
			width: "100%"
		});
		gsap.set(facts, {
			position: "absolute",
			left: 0,
			width: "100%",
			height: "auto"
		});
		facts.forEach((slide, i) => {
			gsap.set(slide, { yPercent: i * 100 });
		});
		const top = window.innerWidth > 1440 ? 100 : 50;
		const historyTl = gsap.timeline({ scrollTrigger: {
			trigger: ".facts",
			start: () => `top+=${headerHeight} ${headerHeight + top}px`,
			end: () => `+=${(facts.length - 1) * 800}`,
			pin: true,
			scrub: .8,
			fastScrollEnd: true,
			preventOverlaps: true,
			invalidateOnRefresh: false,
			onEnter: () => {
				factsSection.classList.remove("_top");
				setActiveCard(0, facts);
			},
			onEnterBack: () => {
				factsSection.classList.remove("_bottom");
				setActiveCard(0, facts);
			},
			onUpdate: (self) => {
				facts.forEach((slide, i) => {
					const currentYPercent = gsap.getProperty(slide, "yPercent");
					if (currentYPercent <= 1 && currentYPercent >= -1) setActiveCard(i, facts);
					if (currentYPercent === 0) slide.classList.add("_completed");
					else slide.classList.remove("_completed");
				});
			},
			onLeave: () => {
				facts.forEach((f) => {
					f.classList.remove("_active");
					f.classList.remove("_completed");
					factsSection.classList.add("_bottom");
				});
			},
			onLeaveBack: () => {
				factsSection.classList.add("_top");
			}
		} });
		if (historyTl.scrollTrigger) activeTriggers.push(historyTl.scrollTrigger);
		function setActiveCard(index, items) {
			items.forEach((item, i) => {
				if (i === index) item.classList.add("_active");
				else item.classList.remove("_active");
			});
		}
		function markAsCompleted(slide) {
			slide.classList.add("_completed");
		}
		facts.forEach((slide, i) => {
			historyTl.to(slide, {
				yPercent: 0,
				ease: "none",
				duration: i * 1
			}, 0);
			historyTl.call(() => {
				markAsCompleted(slide);
				if (historyTl.scrollTrigger.direction === 1) setActiveCard(i, facts);
				else {
					const prevIndex = i - 1;
					if (prevIndex >= 0) setActiveCard(prevIndex, facts);
					else setActiveCard(0, facts);
				}
			}, null, i * 1);
		});
	} else {
		function onEntryFact(entry) {
			entry.forEach((change, i) => {
				const target = change.target;
				if (change.intersectionRatio >= .2) target.classList.add("_active");
				else target.classList.remove("_active");
			});
		}
		let observer = new IntersectionObserver(onEntryFact, { threshold: [.2] });
		function activeFacts(elements) {
			for (let elm of elements) observer.observe(elm);
		}
		window.addEventListener("scroll", () => {
			facts.forEach((currentElement, index) => {
				const rect = currentElement.getBoundingClientRect();
				if (rect.top > 0 && rect.top < window.innerHeight) {
					const prevElement = currentElement.previousElementSibling;
					if (prevElement) {
						const fadeZone = window.innerHeight / 1.5;
						let progress = rect.top / fadeZone;
						progress = Math.max(0, Math.min(1, progress));
						prevElement.style.setProperty("--card-progress", progress);
						prevElement.classList.add("_hide");
						currentElement.classList.remove("_hide");
					} else currentElement.classList.remove("_hide");
				}
				if (rect.top >= window.innerHeight) {
					currentElement.style.setProperty("--card-progress", 1);
					currentElement.classList.remove("_hide");
				}
			});
		});
		if (facts.length > 0) activeFacts(facts);
	}
}
function initSwipers() {
	if (Swiper) {
		new Swiper(".swiperSolutions", {
			loop: true,
			speed: 800,
			autoplay: {
				delay: 4e3,
				disableOnInteraction: false
			},
			pagination: {
				el: ".swiper-pagination",
				clickable: true
			},
			breakpoints: {
				320: {
					slidesPerView: 1.01,
					spaceBetween: 13
				},
				600: {
					slidesPerView: 2,
					spaceBetween: 13
				},
				1024: {
					slidesPerView: 2.6,
					spaceBetween: 30
				},
				1440: {
					slidesPerView: 3.01,
					spaceBetween: 20
				}
			}
		});
		const reviewsSwiper = document.querySelector(".reviewsSwiper");
		if (reviewsSwiper) {
			const navItems = document.querySelectorAll("[data-idx-slide]");
			const swiper = new Swiper(reviewsSwiper, {
				loop: true,
				speed: 800,
				effect: "fade",
				autoHeight: true,
				allowTouchMove: false,
				autoplay: {
					delay: 4e3,
					disableOnInteraction: false
				},
				navigation: {
					nextEl: ".reviews-next",
					prevEl: ".reviews-prev"
				},
				on: {
					init: (swiper) => {
						swiper.autoplay.stop();
						navItems[swiper.realIndex] && navItems[swiper.realIndex].classList.add("_active");
					},
					slideChange: (swiper) => {
						navItems.forEach((item) => {
							item.classList.remove("_active");
						});
						navItems[swiper.realIndex] && navItems[swiper.realIndex].classList.add("_active");
					}
				}
			});
			navItems.forEach((item) => {
				const idx = item.getAttribute("data-idx-slide");
				item.addEventListener("click", () => {
					swiper.slideToLoop(idx);
				});
			});
			let autoplayTimeout;
			new IntersectionObserver((entries) => {
				entries.forEach((entry) => {
					if (entry.isIntersecting) autoplayTimeout = setTimeout(() => {
						swiper.autoplay.start();
					}, 2e3);
					else {
						clearTimeout(autoplayTimeout);
						swiper.autoplay.stop();
					}
				});
			}, { threshold: .2 }).observe(reviewsSwiper);
		}
		new Swiper(".swiperAbout", {
			loop: true,
			speed: 800,
			slidesPerView: 1,
			spaceBetween: 0,
			pagination: {
				el: ".swiper-pagination",
				clickable: true
			}
		});
	}
}
var lazyLoad;
document.addEventListener("DOMContentLoaded", () => {
	lazyLoad = new LazyLoad({ elements_selector: ".lazy" });
	lazyLoad.update();
	initSwipers();
	initMenu();
	Select.initAll("[data-select]");
	Header.addEventListener();
	initAnimation();
	initTab();
	initFile();
	initDropDown();
	initMask();
	initAnchors();
	initTooltipPositioning();
	initMarqueWelcome();
	initSelectForm();
	initStore();
	initCase();
	initTheme();
	initFloatingButton();
	initFacts();
	initGsapScroll();
	document.addEventListener("click", (e) => {
		const target = e.target;
		if (target.closest(".js-stop-click")) return;
		vBoxHandler(e, target);
		initModal(e, target);
		initPopupVideo(e);
	});
	document.addEventListener("keydown", (e) => {
		e.stopImmediatePropagation();
		if (e.keyCode === 27) {
			let popup = document.querySelector(".popup-video--active");
			if (popup) {
				popup.classList.remove("popup-video--active");
				popup.querySelector(".popup-video__wrap").innerHTML = "";
			}
		}
	});
	document.addEventListener("vBoxContentLoaded", () => {
		initTab();
		initDropDown();
		closeAllModals();
		initMask();
		Select.initAll("[data-select]");
		initFile();
	});
	const accordionAll = document.querySelectorAll("[data-acc]");
	if (accordionAll.length) accordionAll.forEach((accordion) => {
		new Accordion(accordion, {
			panel: "[data-acc-panel]",
			btn: "[data-acc-trigger]"
		});
	});
	const changeSeLectForm = document.querySelectorAll("[data-active-select]");
	if (changeSeLectForm.length) {
		const options = document.querySelectorAll(".js-select-dev [data-select-option]");
		changeSeLectForm.forEach((item) => {
			item.addEventListener("click", () => {
				options.forEach((option) => {
					if (option.value === item.dataset.activeSelect) option.click();
				});
			});
		});
	}
});
function initSelectForm() {
	const select = document.querySelectorAll("[data-select-form]");
	if (!select.length) return;
	select.forEach((item) => {
		const trigger = item.querySelector("[data-select-form-trigger]");
		const value = trigger.querySelector("span");
		const inputs = item.querySelectorAll("input");
		trigger.addEventListener("click", () => {
			item.classList.toggle("_active");
		});
		inputs.forEach((input) => {
			input.addEventListener("change", () => {
				if (input.checked) {
					value.textContent = input.value;
					item.classList.remove("_active");
				}
			});
		});
	});
}
function initAnchors() {
	const anchors = document.querySelectorAll("[data-anchor]");
	if (!anchors.length) return;
	lazyLoad.loadAll();
	lazyLoad.update();
	anchors.forEach((el) => {
		el.addEventListener("click", (e) => {
			setTimeout(() => {
				const attr = el.dataset.anchor;
				const blockID = document.getElementById(`${attr}`);
				if (!blockID) return;
				const top = blockID.getBoundingClientRect().top + window.scrollY;
				const headerH = document.querySelector(".header").offsetHeight;
				let calcTop = top - headerH > 0 ? top - headerH : 0;
				window.scrollTo({
					top: calcTop,
					behavior: "smooth"
				});
			}, 100);
		});
	});
}
function initMask() {
	const maskPhone = document.querySelectorAll(".js-mask");
	if (!maskPhone.length) return;
	maskPhone.forEach((el) => {
		IMask(el, { mask: "+{375}(00)000-00-00" });
	});
}
function initAnimation() {
	function onEntry(entry) {
		let time = 0;
		entry.forEach((change, i) => {
			if (change.isIntersecting) {
				if (i === 0) time = 0;
				else time += 200;
				setTimeout(() => {
					change.target.classList.add("el-show");
				}, time);
				if (change.target.classList.contains("js-trigger-anim") && !change.target.classList.contains("_active")) {
					initCounterNum(change.target);
					change.target.classList.add("_active");
				}
			}
		});
	}
	let observer = new IntersectionObserver(onEntry, { threshold: [.2] });
	const elements = document.querySelectorAll(".el-anim");
	const trigger = document.querySelectorAll(".js-trigger-anim");
	const elementsAnimationRight = document.querySelectorAll(".el-anim-right");
	const elementsAnimationLeft = document.querySelectorAll(".el-anim-left");
	const elementsAnimationOpacity = document.querySelectorAll(".el-anim-opacity");
	function animationElement(elements) {
		for (let elm of elements) observer.observe(elm);
	}
	if (elements.length > 0) animationElement(elements);
	if (elementsAnimationOpacity.length > 0) animationElement(elementsAnimationOpacity);
	if (elementsAnimationRight.length > 0) animationElement(elementsAnimationRight);
	if (elementsAnimationLeft.length > 0) animationElement(elementsAnimationLeft);
	if (trigger.length > 0) animationElement(trigger);
}
function initTab() {
	const tabs = document.querySelectorAll("[data-tab]");
	if (!tabs.length) return;
	const handleClick = function() {
		const data = this.dataset.tab;
		const group = this.dataset.tabGroup;
		const targetContent = document.querySelectorAll(`[data-tab-group="${group}"][data-tab-content="${data}"]`);
		if (data === "all") {
			tabs.forEach((el) => {
				el.classList.remove("_active");
			});
			this.classList.add("_active");
			const targetContentAll = document.querySelectorAll(`[data-tab-group="${group}"][data-tab-content]`);
			if (targetContentAll.length) targetContentAll.forEach((el) => {
				el.classList.add("_active");
			});
			return;
		}
		if (!targetContent.length) return;
		const currentTab = document.querySelector(`[data-tab][data-tab-group="${group}"]._active`);
		const currentTabContent = document.querySelectorAll(`[data-tab-content][data-tab-group="${group}"]._active`);
		currentTab && currentTab.classList.remove("_active");
		if (currentTabContent.length) currentTabContent.forEach((el) => {
			el.classList.remove("_active");
		});
		this.classList.add("_active");
		if (targetContent.length) targetContent.forEach((el) => {
			el.classList.add("_active");
		});
	};
	tabs.forEach((tab) => {
		tab.removeEventListener("click", handleClick);
		tab.addEventListener("click", handleClick);
	});
}
function initFile() {
	let footerInps = document.querySelectorAll(".file-input");
	if (footerInps.length) footerInps.forEach((input) => {
		let filesWrap = input.closest(".footer__files");
		input.onchange = function() {
			if (this.files) {
				let divEl = document.createElement("div");
				divEl.className = "fileHolder";
				filesWrap.appendChild(divEl);
				let inp = document.createElement("input");
				inp.name = "file[]";
				inp.type = "file";
				divEl.appendChild(inp);
				let name = this.files[0].name;
				inp.files = this.files;
				let span = document.createElement("span");
				span.className = "file-name";
				span.innerText = name;
				divEl.appendChild(span);
				let btn = document.createElement("span");
				btn.className = "del";
				btn.innerHTML = `
          <svg stroke-width="1">
              <use href="#iconClose"></use>
          </svg>
          `;
				divEl.appendChild(btn);
				btn.onclick = (e) => {
					divEl.remove();
				};
			}
		};
	});
}
window.openModalFix = function openModalFix(target, modal) {
	const overlay = document.querySelector(".js-modal-overlay");
	window.modalFixData.target = target;
	window.modalFixData.heightBtnRect = target.getBoundingClientRect().height;
	let btnRect = target.getBoundingClientRect();
	const modalWidth = modal.offsetWidth;
	const padding = 10;
	let left = btnRect.left;
	if (left < padding) left = padding;
	if (left + modalWidth > window.innerWidth - padding) left = window.innerWidth - modalWidth - padding;
	const arrowPosition = btnRect.left + btnRect.width / 2 - left;
	modal.style.left = left + "px";
	modal.style.top = btnRect.top + window.modalFixData.heightBtnRect + "px";
	modal.style.setProperty("--arrow-left", arrowPosition + "px");
	modal.classList.add("is-open");
	overlay?.classList.add("is-open");
	window.modalFixData.scrollHandler = function scrollHandler(e) {
		const btnRect = window.modalFixData.target.getBoundingClientRect();
		modal.style.top = btnRect.top + window.modalFixData.heightBtnRect + "px";
	};
	window.addEventListener("scroll", window.modalFixData.scrollHandler, { passive: true });
};
window.closeModalFix = function closeModalFix() {
	const modalAll = document.querySelectorAll(".js-modal-fixed");
	const overlay = document.querySelector(".js-modal-overlay");
	modalAll.forEach((modal) => {
		modal.classList.remove("is-open");
	});
	overlay?.classList.remove("is-open");
	if (window.modalFixData.scrollHandler) {
		window.removeEventListener("scroll", window.modalFixData.scrollHandler);
		window.modalFixData.scrollHandler = null;
	}
	window.modalFixData.target = null;
	window.modalFixData.heightBtnRect = 0;
};
function closeAllModals() {
	const dropdownAll = document.querySelectorAll("[data-dropdown]");
	if (dropdownAll.length) dropdownAll.forEach((dropdown) => {
		dropdown.classList.remove("_open");
	});
}
function initModal(e, target) {
	const closeModalBtn = target.closest("[data-close-modal]");
	if (e.target.closest("[data-close-modal]") || closeModalBtn) modalClose();
	const openModalBtn = target.closest("[data-open-modal]");
	if (e.target.closest("[data-open-modal]")) {
		const attr = openModalBtn.dataset.openModal;
		openModal(attr);
	}
}
function handleModalClick(e) {
	if (e.target === this) modalClose();
}
function openModal(attr) {
	modalClose();
	const modal = document.querySelector(`[data-modal="${attr}"]`);
	if (!modal) return;
	modal.classList.add("_active");
	document.body.classList.add("scroll-lock");
	modal.addEventListener("click", handleModalClick);
}
function modalClose() {
	const modalAll = document.querySelectorAll(`[data-modal]`);
	if (!modalAll.length) return;
	modalAll.forEach((modal) => {
		modal.classList.remove("_active");
		document.body.classList.remove("scroll-lock");
		modal.removeEventListener("click", handleModalClick);
	});
}
function initTooltipPositioning() {
	document.querySelectorAll(".tooltip").forEach((tooltip) => {
		const tooltipText = tooltip.querySelector(".tooltip__text");
		const icon = tooltip.querySelector(".tooltip__icon");
		function positionTooltip() {
			const tooltipRect = tooltip.getBoundingClientRect();
			const iconRect = icon.getBoundingClientRect();
			const viewportWidth = window.innerWidth;
			window.innerHeight;
			const MAX_TOOLTIP_WIDTH = 300;
			tooltipText.style.width = "auto";
			tooltipText.style.maxWidth = `${MAX_TOOLTIP_WIDTH}px`;
			tooltipText.style.left = "0";
			tooltipText.style.top = "0";
			requestAnimationFrame(() => {
				let textRect = tooltipText.getBoundingClientRect();
				let textWidth = textRect.width;
				let textHeight = textRect.height;
				if (textWidth < MAX_TOOLTIP_WIDTH) {
					tooltipText.style.width = `${MAX_TOOLTIP_WIDTH}px`;
					textRect = tooltipText.getBoundingClientRect();
					textWidth = textRect.width;
					textHeight = textRect.height;
				}
				let left = 0;
				let top = 0;
				top = -textHeight - 12;
				left = (iconRect.width - textWidth) / 2;
				if (tooltipRect.top + top < 20) top = iconRect.height + 12;
				const leftEdge = tooltipRect.left + left;
				const rightEdge = leftEdge + textWidth;
				console.log(rightEdge);
				if (leftEdge < 20) {
					left = 20 - tooltipRect.left;
					console.log(left);
				} else if (rightEdge > viewportWidth - 20) {
					left = viewportWidth - 20 - textWidth - tooltipRect.left;
					console.log(left);
				}
				tooltipText.style.left = `${left}px`;
				tooltipText.style.top = `${top}px`;
				tooltipText.style.width = `${textWidth}px`;
				tooltipText.style.maxWidth = `${MAX_TOOLTIP_WIDTH}px`;
			});
		}
		const showTooltip = () => {
			positionTooltip();
		};
		tooltip.addEventListener("mouseenter", showTooltip);
		const handleResize = () => {
			if (parseFloat(tooltipText.style.opacity) === 1) positionTooltip();
		};
		window.addEventListener("resize", handleResize);
		tooltip._handleResize = handleResize;
	});
}
function initPopupVideo(event) {
	let openPopupButton = event.target.closest(".popup-video-open");
	if (openPopupButton) {
		const parentNode = openPopupButton.closest("body");
		let popup = parentNode.querySelector(".popup-video");
		if (!popup) {
			if (parentNode) {
				parentNode.insertAdjacentHTML("beforeEnd", "<div class=\"popup-video\"><div class=\"popup-video__close\"></div><div class=\"popup-video__wrap\"></div></div>");
				popup = parentNode.querySelector(".popup-video");
			}
		}
		if (popup) {
			let iframeTemplate = "<iframe name=\"popup-video-iframe\" class=\"popup-video__iframe\" allowfullscreen=\"allowfullscreen\" allow=\"autoplay; fullscreen\" src=\"#VIDEO_HREF#\" scrolling=\"auto\"></iframe>";
			event.preventDefault();
			popup.classList.add("popup-video--active");
			let videoPlayerSrc = openPopupButton.dataset.href ? openPopupButton.dataset.href : openPopupButton.href;
			if (videoPlayerSrc) {
				let idVideoStart;
				let templateHrefYouTube = "?autoplay=1&showinfo=0&rel=0&disablekb=1&iv_load_policy=3";
				if (videoPlayerSrc.indexOf("watch?") !== -1 && videoPlayerSrc.indexOf("v=") !== -1) {
					idVideoStart = videoPlayerSrc.indexOf("v=") + 2;
					videoPlayerSrc = "https://www.youtube.com/embed/" + videoPlayerSrc.slice(idVideoStart, idVideoStart + 11) + templateHrefYouTube;
				} else if (videoPlayerSrc.indexOf("youtu.be/") !== -1) {
					idVideoStart = videoPlayerSrc.indexOf("youtu.be/") + 9;
					videoPlayerSrc = "https://www.youtube.com/embed/" + videoPlayerSrc.slice(idVideoStart, idVideoStart + 11) + templateHrefYouTube;
				} else if (videoPlayerSrc.indexOf("embed/") !== -1) {
					idVideoStart = videoPlayerSrc.indexOf("embed/") + 6;
					videoPlayerSrc = "https://www.youtube.com/embed/" + videoPlayerSrc.slice(idVideoStart, idVideoStart + 11) + templateHrefYouTube;
				}
				let iframeHtml = iframeTemplate.replace(/#VIDEO_HREF#/g, videoPlayerSrc);
				let videoWrap = popup.querySelector(".popup-video__wrap");
				if (videoWrap) videoWrap.innerHTML = iframeHtml;
			}
		}
	}
	if (event.target.classList.contains("popup-video__close")) {
		let popup = event.target.closest(".popup-video");
		if (popup) {
			popup.classList.remove("popup-video--active");
			popup.querySelector(".popup-video__wrap").innerHTML = "";
		}
	}
}
function initTheme() {
	document.querySelector("[data-toggle-theme]").addEventListener("click", (ev) => {
		if (ev.target.checked) document.documentElement.classList.add("_dark-theme");
		else document.documentElement.classList.remove("_dark-theme");
	});
}
function initFloatingButton() {
	let catalogElems = document.querySelectorAll(".arrow-container");
	if (catalogElems.length && window.innerWidth > 1024) catalogElems.forEach((elem) => {
		let circle = elem.querySelector(".floating-button");
		elem.addEventListener("mouseenter", (e) => {
			circle.classList.add("hovered");
		});
		elem.addEventListener("mouseleave", (e) => {
			circle.classList.remove("hovered");
		});
		elem.addEventListener("mousemove", (e) => {
			let x = e.clientX - elem.getBoundingClientRect().left;
			let y = e.clientY - elem.getBoundingClientRect().top;
			circle.style.setProperty(`--x`, Math.round(x) + "px");
			circle.style.setProperty(`--y`, Math.round(y) + "px");
		});
	});
}
function initGsapScroll() {
	const trigger = document.querySelectorAll(" [data-trigger-gsap]");
	if (!trigger.length) return;
	trigger.forEach((btn) => {
		btn.addEventListener("click", () => setTimeout(() => {
			updateGsapScroll();
		}, 500));
	});
}
function updateGsapScroll() {
	console.log("updateGsapScroll");
	if (typeof initFacts === "function") {}
}
