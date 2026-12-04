const { CATEGORIES, categoryByKey, searchMoves } = require('../../data/exercises');
const { navMetrics } = require('../../utils/ui');

const RAIL = CATEGORIES.map((item) => ({ key: item.key, name: item.name }));

Page({
    data: {
        statusBar: navMetrics().statusBar,
        categories: RAIL,
        activeCat: CATEGORIES[0].key,
        activeName: CATEGORIES[0].name,
        moves: CATEGORIES[0].moves,
        keyword: '',
        searching: false,
        resultCount: 0,
    },

    onShow() {
        if (typeof this.getTabBar === 'function' && this.getTabBar()) {
            this.getTabBar().setData({ selected: 1 });
        }
    },

    switchCat(event) {
        const key = event.currentTarget.dataset.key;
        const category = categoryByKey(key);
        this.setData({
            activeCat: category.key,
            activeName: category.name,
            moves: category.moves,
            keyword: '',
            searching: false,
            resultCount: 0,
        });
    },

    onSearch(event) {
        const keyword = event.detail.value;
        const text = String(keyword || '').trim();
        if (text === '') {
            const category = categoryByKey(this.data.activeCat);
            this.setData({ keyword: keyword, searching: false, moves: category.moves, resultCount: 0 });
            return;
        }
        const result = searchMoves(text);
        this.setData({ keyword: keyword, searching: true, moves: result, resultCount: result.length });
    },

    clearSearch() {
        const category = categoryByKey(this.data.activeCat);
        this.setData({ keyword: '', searching: false, moves: category.moves, resultCount: 0 });
    },

    openMove(event) {
        const id = event.currentTarget.dataset.id;
        wx.navigateTo({ url: `/pages/exercise-detail/exercise-detail?id=${id}` });
    },

    goTraining() {
        wx.navigateTo({ url: '/pages/training/training' });
    },
});
